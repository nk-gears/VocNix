'use client';

/**
 * Client-side offline speech-to-text engine powered by TinyASR (Apache 2.0).
 * Runs 100% locally in a Web Worker using single-threaded WebAssembly (no COOP/COEP required).
 * Lazily loaded only when the user opens the Live Transcript modal.
 */

export interface TinyAsrWord {
  text: string;
  start: number;
  join?: boolean;
}

export interface TinyAsrManifestEntry {
  languages: string[];
  model: string;
  version: number;
}

export interface TinyAsrResolvedModel {
  code: string;
  modelUrl: string;
  version: number;
  fileName: string;
}

export type TinyAsrStatus =
  | 'idle'
  | 'initializing'
  | 'downloading'
  | 'loading'
  | 'ready'
  | 'listening'
  | 'unsupported'
  | 'error';

export interface TinyAsrProgress {
  label: string;
  loadedBytes: number;
  totalBytes: number;
}

export interface TinyAsrTranscriptState {
  paragraphs: TinyAsrWord[][];
  openWords: TinyAsrWord[];
  tailWords: TinyAsrWord[];
}

export interface TinyAsrCallbacks {
  onStatus?: (status: TinyAsrStatus, message?: string) => void;
  onProgress?: (progress: TinyAsrProgress | null) => void;
  onTranscript?: (state: TinyAsrTranscriptState) => void;
  onError?: (message: string) => void;
}

const MODELS_MANIFEST_URL =
  'https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models.json';
const FALLBACK_MODEL_BASE =
  'https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models/';
const CACHE_NAME = 'vocnix-tinyasr-v1';
const WASM_BASE = '/vendor/tinyasr/';
const SUPPORTED_WASM_VERSION = 10;

const normalizeCode = (code: string) => code.trim().toLowerCase().replace(/_/g, '-');

/** Resolves the best model entry for each language code respecting `entry.version <= libVersion`. */
function resolveManifest(
  entries: TinyAsrManifestEntry[],
  libVersion: number
): Map<string, TinyAsrManifestEntry> {
  const best = new Map<string, TinyAsrManifestEntry>();
  for (const entry of entries) {
    if (!entry || typeof entry.version !== 'number' || entry.version > libVersion) continue;
    for (const rawCode of entry.languages || []) {
      const code = normalizeCode(rawCode);
      const prev = best.get(code);
      if (!prev || entry.version > prev.version) {
        best.set(code, entry);
      }
    }
  }
  return best;
}

/** Finds the matching language code & model pack in TinyASR's manifest for a VocNix channel code. */
function findModelForLanguage(
  bestMap: Map<string, TinyAsrManifestEntry>,
  languageCode: string
): TinyAsrResolvedModel | null {
  const normalized = normalizeCode(languageCode || '');
  const base = normalized.split('-')[0];
  const candidates = [normalized, base];
  if (base === 'ku') candidates.push('ku-kurmanji', 'ku-sorani');
  if (base === 'zh') candidates.push('zh-hans', 'zh-hant');
  if (base === 'no') candidates.push('no-bokmål', 'no-nynorsk');

  for (const candidate of candidates) {
    if (!candidate) continue;
    const entry = bestMap.get(candidate);
    if (entry) {
      // Find canonical casing from entry.languages
      const canonical =
        entry.languages.find((l) => normalizeCode(l) === candidate) || entry.languages[0];
      const parts = entry.model.split('/');
      const fileName = parts[parts.length - 1] || `${candidate}.tzf.gz`;
      return {
        code: canonical,
        modelUrl: entry.model,
        version: entry.version,
        fileName,
      };
    }
  }
  return null;
}

/** Self-contained single-threaded TinyASR WASM worker source. */
const WORKER_SCRIPT = `
let MEM = null;
let x = null;
const models = {};
const BEAM = 1;
let S = 0;
let M = 0;
let vad = null;
let para = null;

const mem = () => new Uint8Array(MEM.buffer);
function str(p) {
  if (!p) return null;
  const m = mem();
  let e = p;
  while (m[e]) e++;
  return new TextDecoder().decode(m.slice(p, e));
}
function put(b) {
  const p = x.tinyasr_alloc(b.length);
  mem().set(b, p);
  return [p, b.length];
}
function cstr(s) {
  return put(new TextEncoder().encode(s + "\\0"));
}
function free(pair) {
  x.tinyasr_dealloc(pair[0], pair[1]);
}
function withPcm(a, f) {
  const p = x.tinyasr_alloc(a.length * 4);
  new Float32Array(MEM.buffer, p, a.length).set(a);
  try {
    return f(p);
  } finally {
    x.tinyasr_dealloc(p, a.length * 4);
  }
}
function loadModel(file, buf) {
  if (models[file]) return;
  const a = put(new Uint8Array(buf));
  const v = put(vad);
  const err = x.tinyasr_alloc(256);
  const m = x.tinyasr_load(a[0], a[1], v[0], v[1], err, 256);
  free(a);
  free(v);
  const errMsg = str(err);
  x.tinyasr_dealloc(err, 256);
  if (!m) throw new Error(errMsg || ("Could not load model " + file));
  if (para) {
    const pb = put(para);
    const pe = x.tinyasr_alloc(256);
    x.tinyasr_set_para(m, pb[0], pb[1], pe, 256);
    free(pb);
    x.tinyasr_dealloc(pe, 256);
  }
  models[file] = m;
}
function createSession(file, lang) {
  M = models[file];
  if (!M) throw new Error("Model not loaded: " + file);
  const l = cstr(lang || "");
  const err = x.tinyasr_alloc(512);
  mem()[err] = 0;
  const p = x.tinyasr_session_new(M, l[0], x.tinyasr_clock(), BEAM, 0, err, 512);
  const errMsg = str(err);
  free(l);
  x.tinyasr_dealloc(err, 512);
  if (!p) throw new Error(errMsg || "Could not start transcription session");
  return p;
}
function stopSession() {
  if (!S) return;
  const raw = str(x.tinyasr_session_finish(S));
  if (raw) {
    postMessage({ type: "events", ev: JSON.parse(raw) });
  }
  x.tinyasr_session_free(S);
  S = 0;
}

onmessage = async (ev) => {
  const m = ev.data;
  try {
    if (m.type === "init") {
      vad = new Uint8Array(m.vad);
      para = m.para ? new Uint8Array(m.para) : null;
      const now = () => performance.now() / 1000;
      const mod = new WebAssembly.Module(m.wasm);
      const ex = new WebAssembly.Instance(mod, { env: { now } }).exports;
      MEM = ex.memory;
      x = ex;
      const ver = typeof ex.tinyasr_version === "function" ? ex.tinyasr_version() : 10;
      postMessage({ type: "ready", version: ver });
    } else if (m.type === "model") {
      loadModel(m.file, m.buf);
      postMessage({ type: "loaded", file: m.file });
    } else if (m.type === "start") {
      stopSession();
      S = createSession(m.file, m.lang);
      postMessage({ type: "started" });
    } else if (m.type === "audio") {
      if (S) {
        const raw = str(withPcm(m.x, (p) => x.tinyasr_session_push(S, p, m.x.length)));
        if (raw) {
          postMessage({ type: "events", ev: JSON.parse(raw) });
        }
      }
    } else if (m.type === "stop") {
      stopSession();
      postMessage({ type: "stopped" });
    }
  } catch (err) {
    postMessage({ type: "error", text: String((err && err.message) || err) });
  }
};
`;

const WORKLET_PROCESSOR_CODE = `
class VocNixResampler extends AudioWorkletProcessor {
  constructor() {
    super();
    this.r = sampleRate / 16000;
    this.t = 0;
    this.p = 0;
    this.q = 0;
    this.o = [];
  }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (!ch) return true;
    const r = this.r;
    const n = ch.length;
    const x = new Float32Array(n);
    for (let j = 0; j < n; j++) {
      const a = j > 0 ? ch[j - 1] : this.p;
      const b = ch[j];
      const d = j + 1 < n ? ch[j + 1] : ch[j];
      x[j] = r >= 2 ? (a + b + d) / 3 : b;
    }
    let t = this.t;
    while (t < n - 1) {
      const k = Math.floor(t);
      const f = t - k;
      const a = k < 0 ? this.q : x[k];
      this.o.push(a + (x[k + 1] - a) * f);
      t += r;
    }
    this.t = t - n;
    this.p = ch[n - 1];
    this.q = x[n - 1];
    if (this.o.length >= 640) {
      const out = Float32Array.from(this.o);
      this.o = [];
      this.port.postMessage(out, [out.buffer]);
    }
    return true;
  }
}
registerProcessor("vocnix-resampler", VocNixResampler);
`;

async function gunzipIfNeeded(buf: ArrayBuffer): Promise<ArrayBuffer> {
  const head = new Uint8Array(buf, 0, Math.min(2, buf.byteLength));
  if (head[0] !== 0x1f || head[1] !== 0x8b) return buf;
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('Your browser does not support gzip decompression required for offline captions.');
  }
  return new Response(
    new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))
  ).arrayBuffer();
}

async function fetchWithCacheAndProgress(
  url: string,
  label: string,
  options?: {
    onProgress?: (progress: TinyAsrProgress) => void;
    onCacheHit?: () => void;
    onCacheMiss?: () => void;
  }
): Promise<ArrayBuffer> {
  let cache: Cache | null = null;
  if (typeof caches !== 'undefined') {
    try {
      cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(url);
      if (cached) {
        options?.onCacheHit?.();
        return await cached.arrayBuffer();
      }
    } catch {
      cache = null;
    }
  }

  options?.onCacheMiss?.();

  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to download ${label} (HTTP ${res.status})`);
  }

  const totalBytes = Number(res.headers.get('content-length')) || 0;
  let data: ArrayBuffer;

  if (res.body && options?.onProgress) {
    const reader = res.body.getReader();
    const chunks: BlobPart[] = [];
    let loadedBytes = 0;
    options.onProgress({ label, loadedBytes: 0, totalBytes });
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        loadedBytes += value.byteLength;
        options.onProgress({ label, loadedBytes, totalBytes });
      }
    }
    data = await new Blob(chunks).arrayBuffer();
  } else {
    data = await res.arrayBuffer();
  }

  if (cache) {
    try {
      await cache.put(
        url,
        new Response(data.slice(0), {
          headers: { 'Content-Type': 'application/octet-stream' },
        })
      );
    } catch {
      // Storage quota exceeded — proceed with in-memory buffer
    }
  }

  return data;
}

async function pickWasmBinary(): Promise<ArrayBuffer> {
  try {
    const relaxedRes = await fetch(`${WASM_BASE}tinyasr-relaxed.wasm`);
    if (relaxedRes.ok) {
      const buf = await relaxedRes.arrayBuffer();
      if (WebAssembly.validate(buf)) return buf;
    }
  } catch {
    // Fall through to standard SIMD128 build
  }
  const stdRes = await fetch(`${WASM_BASE}tinyasr.wasm`);
  if (!stdRes.ok) {
    throw new Error(`Failed to load speech engine binary (HTTP ${stdRes.status})`);
  }
  return stdRes.arrayBuffer();
}

export function formatTinyAsrTranscript(words: TinyAsrWord[]): string {
  let out = '';
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (w.text === '\n' || w.text === '\n\n') {
      out += w.text;
      continue;
    }
    if (out.length > 0 && !out.endsWith('\n') && !w.join) {
      out += ' ';
    }
    out += w.text;
  }
  return out;
}

export class TinyAsrEngine {
  private callbacks: TinyAsrCallbacks;
  private worker: Worker | null = null;
  private audioCtx: AudioContext | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private workletNode: AudioWorkletNode | null = null;
  private scriptNode: ScriptProcessorNode | null = null;
  private workletUrl: string | null = null;
  private activeTrackId: string | null = null;
  private destroyed = false;
  private isReady = false;
  private modelFile = '';
  private resolvedCode = '';

  private paragraphs: TinyAsrWord[][] = [[]];
  private openWords: TinyAsrWord[] = [];
  private tailWords: TinyAsrWord[] = [];

  constructor(callbacks: TinyAsrCallbacks = {}) {
    this.callbacks = callbacks;
  }

  public getResolvedLanguageCode(): string {
    return this.resolvedCode;
  }

  public isEngineReady(): boolean {
    return this.isReady;
  }

  public clearTranscript(): void {
    this.paragraphs = [[]];
    this.openWords = [];
    this.tailWords = [];
    this.emitTranscript();
  }

  public getPlainText(): string {
    const finalized = this.paragraphs
      .map((p) => formatTinyAsrTranscript(p).trim())
      .filter(Boolean)
      .join('\n\n');
    const open = formatTinyAsrTranscript(this.openWords).trim();
    const tail = formatTinyAsrTranscript(this.tailWords).trim();
    return [finalized, open, tail].filter(Boolean).join(' ').trim();
  }

  private emitTranscript(): void {
    this.callbacks.onTranscript?.({
      paragraphs: this.paragraphs.map((p) => p.slice()),
      openWords: this.openWords.slice(),
      tailWords: this.tailWords.slice(),
    });
  }

  private handleWorkerMessage(ev: MessageEvent): void {
    if (this.destroyed) return;
    const msg = ev.data;
    if (!msg) return;

    if (msg.type === 'events' && Array.isArray(msg.ev)) {
      for (const e of msg.ev) {
        if (e.type === 'commit' && Array.isArray(e.words)) {
          this.paragraphs[this.paragraphs.length - 1].push(...e.words);
          this.openWords = [];
          this.tailWords = [];
        } else if (e.type === 'replace' && Array.isArray(e.words)) {
          const cur = this.paragraphs[this.paragraphs.length - 1];
          cur.splice(0, cur.length, ...e.words);
          this.openWords = [];
          this.tailWords = [];
        } else if (e.type === 'partial') {
          this.openWords = Array.isArray(e.open) ? e.open : [];
          this.tailWords = Array.isArray(e.tail) ? e.tail : [];
        }
      }
      this.emitTranscript();
    } else if (msg.type === 'error') {
      this.callbacks.onStatus?.('error', msg.text || 'Speech recognition error');
      this.callbacks.onError?.(msg.text || 'Speech recognition error');
    }
  }

  public async initialize(languageCode: string, languageName?: string): Promise<boolean> {
    if (typeof window === 'undefined' || typeof WebAssembly === 'undefined') {
      this.callbacks.onStatus?.(
        'unsupported',
        'Live captions require a modern browser with WebAssembly support.'
      );
      return false;
    }
    if (typeof DecompressionStream === 'undefined') {
      this.callbacks.onStatus?.(
        'unsupported',
        'Your browser does not support gzip decompression required for offline captions. Please update your browser.'
      );
      return false;
    }

    try {
      this.callbacks.onStatus?.('initializing', 'Checking offline model catalog...');

      // 1. Fetch manifest and resolve best matching language model
      const manifestRes = await fetch(MODELS_MANIFEST_URL);
      if (!manifestRes.ok) {
        throw new Error(`Could not fetch model catalog (HTTP ${manifestRes.status})`);
      }
      const manifestEntries = (await manifestRes.json()) as TinyAsrManifestEntry[];
      const bestMap = resolveManifest(manifestEntries, SUPPORTED_WASM_VERSION);

      const resolvedModel = findModelForLanguage(bestMap, languageCode);
      if (!resolvedModel) {
        this.callbacks.onStatus?.(
          'unsupported',
          `Offline captions are not yet available for ${languageName || languageCode}.`
        );
        return false;
      }

      const vadEntry = bestMap.get('silero-vad');
      const paraEntry = bestMap.get('tinypar');
      const vadUrl = vadEntry?.model || `${FALLBACK_MODEL_BASE}silero_vad.onnx.gz`;
      const paraUrl = paraEntry?.model || `${FALLBACK_MODEL_BASE}tinypar.tpar.gz`;

      if (this.destroyed) return false;

      // 2. Download or read from cache: WASM + VAD + optional paragraph splitter
      this.callbacks.onStatus?.('loading', 'Preparing speech engine...');
      const [wasmBuf, vadGz, paraGz] = await Promise.all([
        pickWasmBinary(),
        fetchWithCacheAndProgress(vadUrl, 'Voice detector (1.9 MB)'),
        fetchWithCacheAndProgress(paraUrl, 'Paragraph formatter').catch(() => null),
      ]);

      if (this.destroyed) return false;

      const [vadBuf, paraBuf] = await Promise.all([
        gunzipIfNeeded(vadGz),
        paraGz ? gunzipIfNeeded(paraGz).catch(() => null) : Promise.resolve(null),
      ]);

      // 3. Load language model from browser cache if present, else download once and cache
      const label = `${languageName || resolvedModel.code} speech model`;
      const modelGz = await fetchWithCacheAndProgress(resolvedModel.modelUrl, label, {
        onCacheHit: () => {
          this.callbacks.onStatus?.('loading', `Loading cached ${label}...`);
        },
        onCacheMiss: () => {
          this.callbacks.onStatus?.(
            'downloading',
            `Downloading ${label} (one-time, cached offline)...`
          );
        },
        onProgress: (progress) => this.callbacks.onProgress?.(progress),
      });
      this.callbacks.onProgress?.(null);

      if (this.destroyed) return false;

      this.callbacks.onStatus?.('loading', 'Starting offline speech engine...');
      const modelBuf = await gunzipIfNeeded(modelGz);

      if (this.destroyed) return false;

      // 4. Spawn isolated Web Worker
      const blobUrl = URL.createObjectURL(
        new Blob([WORKER_SCRIPT], { type: 'text/javascript' })
      );
      const worker = new Worker(blobUrl);
      worker.addEventListener('message', () => URL.revokeObjectURL(blobUrl), { once: true });
      worker.addEventListener('error', () => URL.revokeObjectURL(blobUrl), { once: true });
      this.worker = worker;

      await new Promise<void>((resolve, reject) => {
        const onInit = (ev: MessageEvent) => {
          if (ev.data?.type === 'ready') {
            worker.removeEventListener('message', onInit);
            resolve();
          } else if (ev.data?.type === 'error') {
            worker.removeEventListener('message', onInit);
            reject(new Error(ev.data.text || 'Failed to initialize WASM engine'));
          }
        };
        worker.addEventListener('message', onInit);
        worker.onerror = (e) => reject(new Error(e.message || 'Speech worker crashed'));
        const transfers: Transferable[] = [wasmBuf, vadBuf];
        if (paraBuf) transfers.push(paraBuf);
        worker.postMessage({ type: 'init', wasm: wasmBuf, vad: vadBuf, para: paraBuf }, transfers);
      });

      if (this.destroyed) return false;

      // 5. Load model into WASM memory
      await new Promise<void>((resolve, reject) => {
        const onLoad = (ev: MessageEvent) => {
          if (ev.data?.type === 'loaded') {
            worker.removeEventListener('message', onLoad);
            resolve();
          } else if (ev.data?.type === 'error') {
            worker.removeEventListener('message', onLoad);
            reject(new Error(ev.data.text || 'Failed to load language model'));
          }
        };
        worker.addEventListener('message', onLoad);
        worker.postMessage(
          { type: 'model', file: resolvedModel.fileName, buf: modelBuf },
          [modelBuf]
        );
      });

      if (this.destroyed) return false;

      worker.onmessage = (ev) => this.handleWorkerMessage(ev);
      this.modelFile = resolvedModel.fileName;
      this.resolvedCode = resolvedModel.code;
      this.isReady = true;

      worker.postMessage({
        type: 'start',
        file: this.modelFile,
        lang: this.resolvedCode,
      });

      this.callbacks.onStatus?.('ready', 'Ready. Waiting for translator audio...');
      return true;
    } catch (err: any) {
      this.callbacks.onProgress?.(null);
      if (this.destroyed) return false;
      const message = err?.message || 'Unable to start offline captions';
      this.callbacks.onStatus?.('error', message);
      this.callbacks.onError?.(message);
      return false;
    }
  }

  /** Attaches (or re-attaches) a live LiveKit remote MediaStreamTrack without altering audio playback. */
  public async attachTrack(track: MediaStreamTrack | null): Promise<void> {
    if (this.destroyed || !this.isReady) return;
    if (!track || track.readyState === 'ended') {
      this.detachAudioTap();
      this.callbacks.onStatus?.('ready', 'Waiting for translator audio...');
      return;
    }
    if (this.activeTrackId === track.id && this.audioCtx && this.audioCtx.state !== 'closed') {
      if (this.audioCtx.state === 'suspended') {
        await this.audioCtx.resume().catch(() => {});
      }
      this.callbacks.onStatus?.('listening', 'Listening to live translation...');
      return;
    }

    this.detachAudioTap();

    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) {
      this.callbacks.onStatus?.('unsupported', 'Web Audio API is unavailable in this browser.');
      return;
    }

    try {
      const ctx: AudioContext = new AudioCtx();
      const stream = new MediaStream([track]);
      const source = ctx.createMediaStreamSource(stream);
      this.audioCtx = ctx;
      this.sourceNode = source;
      this.activeTrackId = track.id;

      const sendChunk = (chunk: Float32Array) => {
        if (this.destroyed || !this.worker) return;
        this.worker.postMessage({ type: 'audio', x: chunk }, [chunk.buffer]);
      };

      // Prefer modern AudioWorklet resampler; fall back to ScriptProcessorNode on older WebViews
      if (ctx.audioWorklet && typeof AudioWorkletNode !== 'undefined') {
        try {
          const url = URL.createObjectURL(
            new Blob([WORKLET_PROCESSOR_CODE], { type: 'text/javascript' })
          );
          this.workletUrl = url;
          await ctx.audioWorklet.addModule(url);
          if (this.destroyed || this.audioCtx !== ctx) return;
          const node = new AudioWorkletNode(ctx, 'vocnix-resampler');
          node.port.onmessage = (ev) => {
            if (ev.data instanceof Float32Array) {
              sendChunk(ev.data);
            }
          };
          source.connect(node);
          this.workletNode = node;
        } catch {
          this.attachScriptProcessorFallback(ctx, source, sendChunk);
        }
      } else {
        this.attachScriptProcessorFallback(ctx, source, sendChunk);
      }

      if (ctx.state === 'suspended') {
        await ctx.resume().catch(() => {});
      }

      this.callbacks.onStatus?.('listening', 'Transcribing live audio locally...');
    } catch (err: any) {
      const msg = err?.message || 'Failed to tap live audio track';
      this.callbacks.onStatus?.('error', msg);
      this.callbacks.onError?.(msg);
    }
  }

  private attachScriptProcessorFallback(
    ctx: AudioContext,
    source: MediaStreamAudioSourceNode,
    sendChunk: (chunk: Float32Array) => void
  ): void {
    const ratio = ctx.sampleRate / 16000;
    const bufferSize = 2048;
    const proc = ctx.createScriptProcessor(bufferSize, 1, 1);
    const muteGain = ctx.createGain();
    muteGain.gain.value = 0;

    let pos = 0;
    let out: number[] = [];

    proc.onaudioprocess = (ev) => {
      if (this.destroyed) return;
      const input = ev.inputBuffer.getChannelData(0);
      const n = input.length;
      while (pos < n - 1) {
        const k = Math.floor(pos);
        const f = pos - k;
        out.push(input[k] + (input[k + 1] - input[k]) * f);
        pos += ratio;
      }
      pos -= n;
      if (out.length >= 640) {
        sendChunk(Float32Array.from(out));
        out = [];
      }
    };

    source.connect(proc);
    proc.connect(muteGain);
    muteGain.connect(ctx.destination);
    this.scriptNode = proc;
  }

  private detachAudioTap(): void {
    this.activeTrackId = null;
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
  }

  public destroy(): void {
    this.destroyed = true;
    this.isReady = false;
    this.detachAudioTap();
    if (this.worker) {
      try {
        this.worker.postMessage({ type: 'stop' });
      } catch {}
      try {
        this.worker.terminate();
      } catch {}
      this.worker = null;
    }
  }
}
