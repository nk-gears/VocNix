import { Mp3Encoder } from '@breezystack/lamejs';

export type RecordingState = 'idle' | 'recording' | 'paused' | 'encoding' | 'ready' | 'error';

export interface Mp3RecordingResult {
  blob: Blob;
  url: string;
  durationSeconds: number;
  sizeBytes: number;
  sessionId?: string;
}

export interface RecoverableRecording {
  id: string;
  roomId?: string;
  languageName?: string;
  eventTitle?: string;
  durationSeconds: number;
  totalBytes: number;
  createdAt: number;
  updatedAt: number;
  status: 'recording' | 'paused' | 'completed';
  bitrateKbps: number;
  sampleRate: number;
  chunkCount: number;
}

interface StoredChunk {
  sessionId: string;
  seq: number;
  data: ArrayBuffer;
}

export interface StartRecordingMeta {
  roomId?: string;
  languageName?: string;
  eventTitle?: string;
  bitrateKbps?: number;
}

const DB_NAME = 'vocnix_mp3_recordings_v1';
const DB_VERSION = 1;
const SESSIONS_STORE = 'sessions';
const CHUNKS_STORE = 'chunks';
const FLUSH_INTERVAL_MS = 5000;
const ENCODE_BLOCK_SIZE = 1152;
const MAX_STORED_AGE_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

const WORKLET_CODE = `
class VocNixMp3Tap extends AudioWorkletProcessor {
  constructor() {
    super();
    this.buf = new Float32Array(4608);
    this.offset = 0;
  }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (!ch) return true;
    let i = 0;
    while (i < ch.length) {
      const copy = Math.min(ch.length - i, this.buf.length - this.offset);
      this.buf.set(ch.subarray(i, i + copy), this.offset);
      this.offset += copy;
      i += copy;
      if (this.offset === this.buf.length) {
        const out = this.buf;
        this.buf = new Float32Array(4608);
        this.offset = 0;
        this.port.postMessage(out, [out.buffer]);
      }
    }
    return true;
  }
}
registerProcessor("vocnix-mp3-tap", VocNixMp3Tap);
`;

function openRecordingsDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(SESSIONS_STORE)) {
          db.createObjectStore(SESSIONS_STORE, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(CHUNKS_STORE)) {
          const store = db.createObjectStore(CHUNKS_STORE, { keyPath: ['sessionId', 'seq'] });
          store.createIndex('by_session', 'sessionId', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('IndexedDB transaction failed'));
    tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted'));
  });
}

async function putSessionMeta(meta: RecoverableRecording): Promise<boolean> {
  const db = await openRecordingsDb();
  if (!db) return false;
  try {
    const tx = db.transaction(SESSIONS_STORE, 'readwrite');
    tx.objectStore(SESSIONS_STORE).put(meta);
    await txDone(tx);
    return true;
  } catch {
    return false;
  } finally {
    db.close();
  }
}

async function appendChunkToDb(
  sessionId: string,
  seq: number,
  data: ArrayBuffer,
  meta: RecoverableRecording
): Promise<boolean> {
  const db = await openRecordingsDb();
  if (!db) return false;
  try {
    const tx = db.transaction([CHUNKS_STORE, SESSIONS_STORE], 'readwrite');
    const chunk: StoredChunk = { sessionId, seq, data };
    tx.objectStore(CHUNKS_STORE).put(chunk);
    tx.objectStore(SESSIONS_STORE).put(meta);
    await txDone(tx);
    return true;
  } catch {
    return false;
  } finally {
    db.close();
  }
}

async function readChunksFromDb(sessionId: string): Promise<ArrayBuffer[]> {
  const db = await openRecordingsDb();
  if (!db) return [];
  try {
    const tx = db.transaction(CHUNKS_STORE, 'readonly');
    const idx = tx.objectStore(CHUNKS_STORE).index('by_session');
    const req = idx.getAll(IDBKeyRange.only(sessionId));
    const rows = await new Promise<StoredChunk[]>((resolve, reject) => {
      req.onsuccess = () => resolve((req.result as StoredChunk[]) || []);
      req.onerror = () => reject(req.error);
    });
    rows.sort((a, b) => a.seq - b.seq);
    return rows.map((r) => r.data);
  } catch {
    return [];
  } finally {
    db.close();
  }
}

async function deleteSessionFromDb(sessionId: string): Promise<void> {
  const db = await openRecordingsDb();
  if (!db) return;
  try {
    const tx = db.transaction([SESSIONS_STORE, CHUNKS_STORE], 'readwrite');
    tx.objectStore(SESSIONS_STORE).delete(sessionId);
    const idx = tx.objectStore(CHUNKS_STORE).index('by_session');
    const keysReq = idx.getAllKeys(IDBKeyRange.only(sessionId));
    await new Promise<void>((resolve) => {
      keysReq.onsuccess = () => {
        const keys = keysReq.result || [];
        const chunkStore = tx.objectStore(CHUNKS_STORE);
        for (const k of keys) chunkStore.delete(k);
        resolve();
      };
      keysReq.onerror = () => resolve();
    });
    await txDone(tx);
  } catch {
    // ignore cleanup failure
  } finally {
    db.close();
  }
}

/**
 * Crash-safe, streaming mono MP3 recorder backed by IndexedDB.
 * Encodes small PCM frames live (64 kbps speech default ≈ 28 MB/hr) so RAM stays flat (~15–30 MB)
 * for multi-hour sessions and Stop is nearly instant without calling decodeAudioData().
 */
export class Mp3Recorder {
  private mediaStream: MediaStream | null = null;
  private audioCtx: AudioContext | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private workletNode: AudioWorkletNode | null = null;
  private scriptNode: ScriptProcessorNode | null = null;
  private workletUrl: string | null = null;

  private encoder: Mp3Encoder | null = null;
  private pendingMp3Bytes: Uint8Array[] = [];
  private memoryFallbackChunks: ArrayBuffer[] = [];
  private pcmRemainder: Int16Array = new Int16Array(0);
  private usingIndexedDb = true;
  private flushChain: Promise<void> = Promise.resolve();

  private sessionId: string | null = null;
  private sessionMeta: RecoverableRecording | null = null;
  private chunkSeq = 0;

  private state: RecordingState = 'idle';
  private timerId: ReturnType<typeof setInterval> | null = null;
  private flushTimerId: ReturnType<typeof setInterval> | null = null;
  private elapsedSeconds = 0;

  private onStateChange?: (state: RecordingState) => void;
  private onTick?: (seconds: number) => void;
  private onError?: (err: Error) => void;

  constructor(options?: {
    onStateChange?: (state: RecordingState) => void;
    onTick?: (seconds: number) => void;
    onError?: (err: Error) => void;
  }) {
    this.onStateChange = options?.onStateChange;
    this.onTick = options?.onTick;
    this.onError = options?.onError;
  }

  public getState(): RecordingState {
    return this.state;
  }

  public getElapsedSeconds(): number {
    return this.elapsedSeconds;
  }

  public getSessionId(): string | null {
    return this.sessionId;
  }

  private setState(state: RecordingState) {
    this.state = state;
    this.onStateChange?.(state);
  }

  /** Lists saved/unfinished recordings in IndexedDB (auto-pruning entries older than 7 days). */
  public static async listRecoverableSessions(roomId?: string): Promise<RecoverableRecording[]> {
    const db = await openRecordingsDb();
    if (!db) return [];
    let all: RecoverableRecording[] = [];
    try {
      const tx = db.transaction(SESSIONS_STORE, 'readonly');
      const req = tx.objectStore(SESSIONS_STORE).getAll();
      all = await new Promise<RecoverableRecording[]>((resolve) => {
        req.onsuccess = () => resolve((req.result as RecoverableRecording[]) || []);
        req.onerror = () => resolve([]);
      });
    } catch {
      return [];
    } finally {
      db.close();
    }

    const now = Date.now();
    const valid: RecoverableRecording[] = [];
    for (const s of all) {
      if (now - (s.updatedAt || s.createdAt) > MAX_STORED_AGE_MS || s.totalBytes <= 0) {
        deleteSessionFromDb(s.id).catch(() => {});
        continue;
      }
      if (!roomId || !s.roomId || s.roomId === roomId) {
        valid.push(s);
      }
    }
    valid.sort((a, b) => (b.updatedAt || b.createdAt) - (a.updatedAt || a.createdAt));
    return valid;
  }

  /** Reassembles a previously flushed MP3 session from IndexedDB into a downloadable Blob. */
  public static async recoverSession(sessionId: string): Promise<Mp3RecordingResult> {
    const db = await openRecordingsDb();
    if (!db) {
      throw new Error('Browser storage (IndexedDB) is unavailable.');
    }
    let meta: RecoverableRecording | null = null;
    try {
      const tx = db.transaction(SESSIONS_STORE, 'readonly');
      const req = tx.objectStore(SESSIONS_STORE).get(sessionId);
      meta = await new Promise<RecoverableRecording | null>((resolve) => {
        req.onsuccess = () => resolve((req.result as RecoverableRecording) || null);
        req.onerror = () => resolve(null);
      });
    } finally {
      db.close();
    }

    if (!meta) {
      throw new Error('Saved recording was not found.');
    }

    const chunkBuffers = await readChunksFromDb(sessionId);
    if (chunkBuffers.length === 0) {
      throw new Error('No audio chunks found for this saved recording.');
    }

    const blob = new Blob(chunkBuffers, { type: 'audio/mp3' });
    const url = URL.createObjectURL(blob);
    return {
      blob,
      url,
      durationSeconds: meta.durationSeconds || 0,
      sizeBytes: blob.size,
      sessionId,
    };
  }

  /** Deletes a saved recording session and its MP3 chunks from IndexedDB. */
  public static async discardSession(sessionId: string): Promise<void> {
    await deleteSessionFromDb(sessionId);
  }

  /**
   * Start streaming mono MP3 recording from the microphone.
   */
  public async start(deviceId?: string, meta?: StartRecordingMeta): Promise<void> {
    try {
      if (this.state === 'recording') return;

      this.resetBuffers();
      this.elapsedSeconds = 0;
      this.onTick?.(0);

      const bitrateKbps = meta?.bitrateKbps || 64; // Crisp speech mono (~28 MB/hr)

      // Prefer ideal deviceId so capture stays resilient if USB interfaces change
      const constraints: MediaStreamConstraints = {
        audio: deviceId && deviceId !== 'default' ? { deviceId: { ideal: deviceId } } : true,
        video: false,
      };

      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      this.mediaStream = stream;

      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      const ctx: AudioContext = new AudioCtx();
      this.audioCtx = ctx;
      const sampleRate = ctx.sampleRate || 48000;

      // Initialize streaming mono MP3 encoder
      this.encoder = new Mp3Encoder(1, sampleRate, bitrateKbps);

      const sessionId = `rec_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      this.sessionId = sessionId;
      this.chunkSeq = 0;
      this.sessionMeta = {
        id: sessionId,
        roomId: meta?.roomId,
        languageName: meta?.languageName,
        eventTitle: meta?.eventTitle,
        durationSeconds: 0,
        totalBytes: 0,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        status: 'recording',
        bitrateKbps,
        sampleRate,
        chunkCount: 0,
      };

      this.usingIndexedDb = await putSessionMeta(this.sessionMeta);

      const source = ctx.createMediaStreamSource(stream);
      this.sourceNode = source;

      const handlePcm = (chunk: Float32Array) => {
        if (this.state !== 'recording') return;
        this.encodePcmChunk(chunk);
      };

      if (ctx.audioWorklet && typeof AudioWorkletNode !== 'undefined') {
        try {
          const url = URL.createObjectURL(new Blob([WORKLET_CODE], { type: 'text/javascript' }));
          this.workletUrl = url;
          await ctx.audioWorklet.addModule(url);
          const node = new AudioWorkletNode(ctx, 'vocnix-mp3-tap');
          node.port.onmessage = (ev) => {
            if (ev.data instanceof Float32Array) {
              handlePcm(ev.data);
            }
          };
          source.connect(node);
          this.workletNode = node;
        } catch {
          this.attachScriptProcessorFallback(ctx, source, handlePcm);
        }
      } else {
        this.attachScriptProcessorFallback(ctx, source, handlePcm);
      }

      if (ctx.state === 'suspended') {
        await ctx.resume().catch(() => {});
      }

      this.setState('recording');

      this.timerId = setInterval(() => {
        if (this.state === 'recording') {
          this.elapsedSeconds += 1;
          this.onTick?.(this.elapsedSeconds);
        }
      }, 1000);

      // Flush encoded MP3 chunks every 5s to keep RAM flat & survive crashes
      this.flushTimerId = setInterval(() => {
        if (this.state === 'recording' || this.state === 'paused') {
          this.enqueueFlush(this.state);
        }
      }, FLUSH_INTERVAL_MS);
    } catch (err: any) {
      this.cleanupStream();
      this.setState('error');
      this.onError?.(err instanceof Error ? err : new Error(String(err)));
      throw err;
    }
  }

  private attachScriptProcessorFallback(
    ctx: AudioContext,
    source: MediaStreamAudioSourceNode,
    onChunk: (chunk: Float32Array) => void
  ): void {
    const proc = ctx.createScriptProcessor(4096, 1, 1);
    const muteGain = ctx.createGain();
    muteGain.gain.value = 0;

    proc.onaudioprocess = (ev) => {
      if (this.state !== 'recording') return;
      const input = ev.inputBuffer.getChannelData(0);
      onChunk(new Float32Array(input));
    };

    source.connect(proc);
    proc.connect(muteGain);
    muteGain.connect(ctx.destination);
    this.scriptNode = proc;
  }

  private encodePcmChunk(floatSamples: Float32Array): void {
    if (!this.encoder) return;

    const incoming = this.floatToInt16(floatSamples);
    let combined: Int16Array;
    if (this.pcmRemainder.length > 0) {
      combined = new Int16Array(this.pcmRemainder.length + incoming.length);
      combined.set(this.pcmRemainder, 0);
      combined.set(incoming, this.pcmRemainder.length);
    } else {
      combined = incoming;
    }

    let offset = 0;
    while (offset + ENCODE_BLOCK_SIZE <= combined.length) {
      const frame = combined.subarray(offset, offset + ENCODE_BLOCK_SIZE);
      const mp3Buf = this.encoder.encodeBuffer(frame);
      if (mp3Buf && mp3Buf.length > 0) {
        this.pendingMp3Bytes.push(mp3Buf);
      }
      offset += ENCODE_BLOCK_SIZE;
    }

    this.pcmRemainder =
      offset < combined.length ? combined.slice(offset) : new Int16Array(0);
  }

  private enqueueFlush(nextStatus: 'recording' | 'paused' | 'completed'): Promise<void> {
    this.flushChain = this.flushChain
      .then(() => this.flushPendingToStorage(nextStatus))
      .catch(() => {});
    return this.flushChain;
  }

  private async flushPendingToStorage(nextStatus: 'recording' | 'paused' | 'completed'): Promise<void> {
    if (!this.sessionId || !this.sessionMeta) return;

    const pending = this.pendingMp3Bytes;
    this.pendingMp3Bytes = [];

    if (pending.length === 0) {
      this.sessionMeta = {
        ...this.sessionMeta,
        durationSeconds: this.elapsedSeconds,
        updatedAt: Date.now(),
        status: nextStatus,
      };
      if (this.usingIndexedDb) {
        await putSessionMeta(this.sessionMeta);
      }
      return;
    }

    let totalLen = 0;
    for (const part of pending) totalLen += part.byteLength;
    const merged = new Uint8Array(totalLen);
    let pos = 0;
    for (const part of pending) {
      merged.set(part, pos);
      pos += part.byteLength;
    }

    const buffer = merged.buffer;
    const seq = this.chunkSeq++;
    this.sessionMeta = {
      ...this.sessionMeta,
      durationSeconds: this.elapsedSeconds,
      totalBytes: this.sessionMeta.totalBytes + totalLen,
      chunkCount: this.chunkSeq,
      updatedAt: Date.now(),
      status: nextStatus,
    };

    if (this.usingIndexedDb) {
      const ok = await appendChunkToDb(this.sessionId, seq, buffer, this.sessionMeta);
      if (!ok) {
        // Quota hit or storage blocked — fall back cleanly to memory for remainder
        this.usingIndexedDb = false;
        this.memoryFallbackChunks.push(buffer);
      }
    } else {
      this.memoryFallbackChunks.push(buffer);
    }
  }

  public pause(): void {
    if (this.state === 'recording') {
      this.setState('paused');
      this.enqueueFlush('paused');
    }
  }

  public resume(): void {
    if (this.state === 'paused') {
      if (this.audioCtx && this.audioCtx.state === 'suspended') {
        this.audioCtx.resume().catch(() => {});
      }
      this.setState('recording');
    }
  }

  /**
   * Stop recording, flush final MP3 tail frame, and return the assembled Blob almost instantly.
   * Zero decodeAudioData() call — safe for multi-hour sessions.
   */
  public async stop(): Promise<Mp3RecordingResult> {
    if (this.state === 'idle' || this.state === 'encoding') {
      throw new Error('No active recording');
    }

    if (this.timerId) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
    if (this.flushTimerId) {
      clearInterval(this.flushTimerId);
      this.flushTimerId = null;
    }

    this.setState('encoding');

    try {
      // Stop live capture nodes & release mic immediately
      this.cleanupStream();

      // Encode any trailing PCM samples (< 1152) and flush final MP3 frame
      if (this.encoder) {
        if (this.pcmRemainder.length > 0) {
          const padded = new Int16Array(ENCODE_BLOCK_SIZE);
          padded.set(this.pcmRemainder, 0);
          const tail = this.encoder.encodeBuffer(padded);
          if (tail && tail.length > 0) {
            this.pendingMp3Bytes.push(tail);
          }
          this.pcmRemainder = new Int16Array(0);
        }
        const flushed = this.encoder.flush();
        if (flushed && flushed.length > 0) {
          this.pendingMp3Bytes.push(flushed);
        }
        this.encoder = null;
      }

      // Flush final MP3 chunk to IndexedDB / fallback memory
      await this.enqueueFlush('completed');

      const sessionId = this.sessionId;
      let parts: ArrayBuffer[] = [];
      if (this.usingIndexedDb && sessionId) {
        parts = await readChunksFromDb(sessionId);
      }
      if (parts.length === 0 && this.memoryFallbackChunks.length > 0) {
        parts = this.memoryFallbackChunks;
      }
      if (parts.length === 0) {
        throw new Error('No audio data captured');
      }

      const mp3Blob = new Blob(parts, { type: 'audio/mp3' });
      const mp3Url = URL.createObjectURL(mp3Blob);

      // Clear in-memory copies (IndexedDB retains it until New Recording / Discard)
      this.memoryFallbackChunks = [];

      const result: Mp3RecordingResult = {
        blob: mp3Blob,
        url: mp3Url,
        durationSeconds: this.elapsedSeconds,
        sizeBytes: mp3Blob.size,
        sessionId: sessionId || undefined,
      };

      this.setState('ready');
      return result;
    } catch (err: any) {
      this.setState('error');
      this.onError?.(err instanceof Error ? err : new Error(String(err)));
      throw err;
    }
  }

  public static downloadMp3(url: string, filename: string = 'recording.mp3') {
    const a = document.createElement('a');
    a.href = url;
    a.download = filename.endsWith('.mp3') ? filename : `${filename}.mp3`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  private floatToInt16(samples: Float32Array): Int16Array {
    const len = samples.length;
    const output = new Int16Array(len);
    for (let i = 0; i < len; i++) {
      const s = Math.max(-1, Math.min(1, samples[i]));
      output[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
    }
    return output;
  }

  private resetBuffers() {
    this.pendingMp3Bytes = [];
    this.memoryFallbackChunks = [];
    this.pcmRemainder = new Int16Array(0);
    this.chunkSeq = 0;
  }

  private cleanupStream() {
    if (this.workletNode) {
      try {
        this.workletNode.port.onmessage = null;
        this.workletNode.disconnect();
      } catch {}
      this.workletNode = null;
    }
    if (this.scriptNode) {
      try {
        this.scriptNode.onaudioprocess = null;
        this.scriptNode.disconnect();
      } catch {}
      this.scriptNode = null;
    }
    if (this.sourceNode) {
      try {
        this.sourceNode.disconnect();
      } catch {}
      this.sourceNode = null;
    }
    if (this.workletUrl) {
      try {
        URL.revokeObjectURL(this.workletUrl);
      } catch {}
      this.workletUrl = null;
    }
    if (this.audioCtx) {
      try {
        this.audioCtx.close().catch(() => {});
      } catch {}
      this.audioCtx = null;
    }
    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {}
      });
      this.mediaStream = null;
    }
  }

  /** Resets the recorder and deletes the active IndexedDB session when explicitly discarded. */
  public destroy(discardPersisted: boolean = false) {
    if (this.timerId) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
    if (this.flushTimerId) {
      clearInterval(this.flushTimerId);
      this.flushTimerId = null;
    }
    this.cleanupStream();
    this.encoder = null;
    const oldSessionId = this.sessionId;
    this.sessionId = null;
    this.sessionMeta = null;
    this.resetBuffers();
    if (discardPersisted && oldSessionId) {
      deleteSessionFromDb(oldSessionId).catch(() => {});
    }
    this.setState('idle');
  }
}
