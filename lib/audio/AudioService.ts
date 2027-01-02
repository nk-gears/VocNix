import {
  Room,
  RoomEvent,
  Track,
  RemoteTrack,
  RemoteParticipant,
  LocalAudioTrack,
  createLocalAudioTrack,
  ConnectionState,
  DisconnectReason,
  TrackPublication,
  AudioPresets,
} from 'livekit-client';

export type AudioConnectionStatus =
  | 'idle'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'disconnected'
  | 'error';

export interface AnnouncementData {
  id: string;
  roomId?: string;
  senderName?: string;
  languageCode?: string;
  message: string;
  createdAt: string;
}

export type MonoInputChannel = 'left' | 'right';

export interface AudioServiceCallbacks {
  onConnectionChange?: (state: AudioConnectionStatus) => void;
  onParticipantCountChange?: (count: number) => void;
  onAudioLevelChange?: (level: number) => void; // 0.0 to 1.0
  onChannelLevelsChange?: (levels: [number, number]) => void; // [left, right] RMS 0.0 to 1.0 (USB fallback)
  onInputChannelsDetected?: (channels: number) => void;
  onRemoteTrackChange?: (track: RemoteTrack | null) => void;
  onAudioPlaybackBlocked?: (blocked: boolean) => void;
  onAnnouncementReceived?: (announcement: AnnouncementData) => void;
  onAnnouncementsCleared?: (roomId?: string) => void;
  onDisconnected?: (reason?: DisconnectReason) => void;
  onError?: (err: Error) => void;
}

/** Detects iOS / iPadOS WebKit (Safari & in-app WebViews like WhatsApp/Instagram). */
export function isIosWebKit(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  if (/iPhone|iPad|iPod/i.test(ua)) return true;
  // iPadOS 13+ reports Macintosh in UA with multi-touch support
  return navigator.platform === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1;
}

export class AudioService {
  private room: Room | null = null;
  private localAudioTrack: LocalAudioTrack | null = null;
  private audioContext: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private animationFrameId: number | null = null;
  private callbacks: AudioServiceCallbacks = {};
  private remoteAudioElement: HTMLAudioElement | null = null;
  private remoteAudioTrack: RemoteTrack | null = null;
  private isMicMuted: boolean = false;
  private isMonoChannel: boolean = true;

  // Audience Output Volume Boost Pipeline (Web Audio GainNode + soft limiter up to 300%)
  private outputAudioContext: AudioContext | null = null;
  private outputSourceNode: MediaStreamAudioSourceNode | null = null;
  private outputGainNode: GainNode | null = null;
  private outputCompressorNode: DynamicsCompressorNode | null = null;
  private currentOutputGain: number = 1.0;
  private isOutputMuted: boolean = false;

  // USB Audio Interface Fallback Pipeline (Web Audio ChannelSplitter -> L/R routing)
  private rawInputStream: MediaStream | null = null;
  private splitterNode: ChannelSplitterNode | null = null;
  private monoGainNode: GainNode | null = null;
  private channelAnalysers: [AnalyserNode, AnalyserNode] | null = null;
  private detectedInputChannels: number = 1;
  private isUsbFallbackActive: boolean = false;
  private currentMonoChannel: MonoInputChannel = 'left';
  private selectedAudioDeviceId: string | undefined = undefined;

  constructor(callbacks: AudioServiceCallbacks = {}) {
    this.callbacks = callbacks;
  }

  public setCallbacks(callbacks: AudioServiceCallbacks) {
    this.callbacks = { ...this.callbacks, ...callbacks };
  }

  public getConnectionState(): ConnectionState {
    return this.room ? this.room.state : ConnectionState.Disconnected;
  }

  public isMuted(): boolean {
    return this.isMicMuted;
  }

  public isMono(): boolean {
    return this.isMonoChannel;
  }

  public isUsingUsbFallback(): boolean {
    return this.isUsbFallbackActive;
  }

  public getDetectedInputChannels(): number {
    return this.detectedInputChannels;
  }

  /** Returns the currently subscribed remote LiveKit audio MediaStreamTrack (read-only tap for live captions). */
  public getRemoteAudioMediaStreamTrack(): MediaStreamTrack | null {
    return this.remoteAudioTrack?.mediaStreamTrack || null;
  }

  /** Web Audio GainNode boost is bypassed on iOS/iPadOS WebKit to avoid silent WebRTC routing & silent-switch muting. */
  public isVolumeBoostSupported(): boolean {
    return !isIosWebKit();
  }

  /** Ensures the native `<audio>` element is always registered and bound to any already-subscribed remote track. */
  public setRemoteAudioElement(el: HTMLAudioElement | null): void {
    this.remoteAudioElement = el;
    if (!el) return;
    this.configureAudioElement(el);
    if (this.remoteAudioTrack) {
      this.attachRemoteAudioTrack(this.remoteAudioTrack);
    }
  }

  private configureAudioElement(el: HTMLAudioElement): void {
    el.autoplay = true;
    el.setAttribute('playsinline', '');
    el.setAttribute('webkit-playsinline', '');
    el.setAttribute('x-webkit-airplay', 'allow');
  }

  private attachRemoteAudioTrack(track: RemoteTrack): void {
    this.remoteAudioTrack = track;
    if (this.remoteAudioElement) {
      this.configureAudioElement(this.remoteAudioElement);
      try {
        track.detach(this.remoteAudioElement);
      } catch {}
      track.attach(this.remoteAudioElement);
    }
    this.teardownOutputBoostNodes();
    this.applyOutputVolume();
    this.tryPlayAudioElement();
    this.callbacks.onRemoteTrackChange?.(track);
  }

  private tryPlayAudioElement(): void {
    const el = this.remoteAudioElement;
    if (!el || this.isOutputMuted) return;
    const playPromise = el.play();
    if (playPromise && typeof playPromise.then === 'function') {
      playPromise
        .then(() => {
          this.callbacks.onAudioPlaybackBlocked?.(false);
        })
        .catch(() => {
          this.callbacks.onAudioPlaybackBlocked?.(true);
        });
    }
  }

  /** Call directly inside a user tap/click gesture to unlock playback on iOS Safari, WhatsApp WebView & strict desktop browsers. */
  public async unlockAudioPlayback(): Promise<boolean> {
    let unlocked = true;
    if (this.remoteAudioElement) {
      this.configureAudioElement(this.remoteAudioElement);
      if (!this.isOutputMuted) {
        this.remoteAudioElement.muted = false;
      }
      if (this.remoteAudioTrack) {
        try {
          this.remoteAudioTrack.attach(this.remoteAudioElement);
        } catch {}
      }
      // Call play() synchronously before awaiting startAudio() so iOS keeps the gesture token
      const elPlay = this.remoteAudioElement.play();
      if (elPlay && typeof elPlay.catch === 'function') {
        elPlay.catch(() => {
          unlocked = false;
        });
      }
    }

    if (this.room) {
      try {
        await this.room.startAudio();
      } catch {
        unlocked = false;
      }
      if (!this.room.canPlaybackAudio) {
        unlocked = false;
      }
    }

    if (this.isVolumeBoostSupported() && this.currentOutputGain > 1 && !this.isOutputMuted) {
      await this.resumeOutputAudio();
    }

    this.applyOutputVolume();
    if (this.remoteAudioElement && !this.isOutputMuted) {
      try {
        await this.remoteAudioElement.play();
        unlocked = true;
      } catch {
        if (this.room && !this.room.canPlaybackAudio) {
          unlocked = false;
        }
      }
    }

    this.callbacks.onAudioPlaybackBlocked?.(!unlocked);
    return unlocked;
  }

  // ==========================================================
  // TRANSLATOR AUDIO PIPELINE
  // ==========================================================
  public async connectTranslator(params: {
    wsUrl: string;
    token: string;
    audioDeviceId?: string;
    useMono?: boolean;
    useUsbInterfaceFallback?: boolean;
    monoChannel?: MonoInputChannel;
  }): Promise<void> {
    try {
      this.callbacks.onConnectionChange?.('connecting');
      const useMono = params.useMono !== false;
      this.isMonoChannel = useMono;
      this.isUsbFallbackActive = Boolean(params.useUsbInterfaceFallback);
      this.currentMonoChannel = params.monoChannel === 'right' ? 'right' : 'left';
      this.selectedAudioDeviceId = params.audioDeviceId;

      // 1. Build microphone capture pipeline (standard DSP or USB L/R fallback)
      const builtTrack = await this.buildTranslatorTrack({
        audioDeviceId: this.selectedAudioDeviceId,
        useMono,
        useUsbInterfaceFallback: this.isUsbFallbackActive,
        monoChannel: this.currentMonoChannel,
      });
      this.localAudioTrack = builtTrack;
      this.isMicMuted = false;

      // 2. Connect to real-time audio room
      // Mono: AudioPresets.speech (24 kbps), DTX + RED, forceStereo: false
      // Stereo: AudioPresets.musicStereo, forceStereo: true, DTX + RED disabled
      this.room = new Room({
        adaptiveStream: true,
        dynacast: true,
        audioCaptureDefaults: {
          autoGainControl: !this.isUsbFallbackActive,
          echoCancellation: !this.isUsbFallbackActive,
          noiseSuppression: !this.isUsbFallbackActive,
          channelCount: useMono && !this.isUsbFallbackActive ? 1 : 2,
        },
        publishDefaults: {
          audioPreset: useMono ? AudioPresets.speech : AudioPresets.musicStereo,
          forceStereo: !useMono,
          dtx: useMono,
          red: useMono,
        },
      });

      this.setupRoomEvents();

      await this.room.connect(params.wsUrl, params.token);

      // 3. Publish microphone track with explicit mono/stereo encoding
      await this.publishTranslatorTrack(this.localAudioTrack, useMono);

      this.callbacks.onConnectionChange?.('connected');
      this.updateParticipantCount();
    } catch (err: any) {
      this.callbacks.onConnectionChange?.('error');
      const friendly = this.describeCaptureError(err);
      this.callbacks.onError?.(friendly);
      this.cleanup();
      throw friendly;
    }
  }

  /** Instantaneously switch Left / Right channel routing when USB fallback is active (zero disconnect). */
  public setMonoChannel(channel: MonoInputChannel): void {
    this.currentMonoChannel = channel === 'right' ? 'right' : 'left';
    if (!this.splitterNode || !this.monoGainNode) return;
    try {
      this.splitterNode.disconnect(this.monoGainNode);
    } catch {}
    const index = this.currentMonoChannel === 'right' && this.detectedInputChannels > 1 ? 1 : 0;
    this.splitterNode.connect(this.monoGainNode, index, 0);
  }

  /** Hot-swap capture pipeline (standard DSP <-> USB L/R fallback) on the live connected room. */
  public async switchTranslatorCaptureMode(params: {
    useUsbInterfaceFallback: boolean;
    monoChannel?: MonoInputChannel;
    audioDeviceId?: string;
    useMono?: boolean;
  }): Promise<void> {
    const wasMuted = this.isMicMuted;
    const useMono = params.useMono !== undefined ? params.useMono : this.isMonoChannel;
    const nextUsb = Boolean(params.useUsbInterfaceFallback);
    const nextChannel: MonoInputChannel =
      params.monoChannel === 'right' ? 'right' : params.monoChannel === 'left' ? 'left' : this.currentMonoChannel;
    const nextDeviceId = params.audioDeviceId !== undefined ? params.audioDeviceId : this.selectedAudioDeviceId;

    this.isMonoChannel = useMono;
    this.isUsbFallbackActive = nextUsb;
    this.currentMonoChannel = nextChannel;
    this.selectedAudioDeviceId = nextDeviceId;

    if (!this.room || this.room.state !== ConnectionState.Connected) {
      return;
    }

    try {
      // Unpublish & release current mic track first so USB interfaces never stay locked
      await this.teardownLocalPipeline(true);

      const newTrack = await this.buildTranslatorTrack({
        audioDeviceId: nextDeviceId,
        useMono,
        useUsbInterfaceFallback: nextUsb,
        monoChannel: nextChannel,
      });
      this.localAudioTrack = newTrack;

      if (wasMuted) {
        await this.localAudioTrack.mute();
        this.isMicMuted = true;
      } else {
        this.isMicMuted = false;
      }

      await this.publishTranslatorTrack(this.localAudioTrack, useMono);
    } catch (err: any) {
      const friendly = this.describeCaptureError(err);
      this.callbacks.onError?.(friendly);
      throw friendly;
    }
  }

  private async publishTranslatorTrack(track: LocalAudioTrack, useMono: boolean): Promise<void> {
    if (!this.room) return;
    // Ensure only one microphone publication exists for this translator
    for (const pub of Array.from(this.room.localParticipant.audioTrackPublications.values())) {
      if (pub.source === Track.Source.Microphone && pub.track) {
        await this.room.localParticipant.unpublishTrack(pub.track, true).catch(() => {});
      }
    }

    await this.room.localParticipant.publishTrack(track, {
      name: useMono
        ? this.isUsbFallbackActive
          ? `translator-mic-mono-${this.currentMonoChannel}`
          : 'translator-mic'
        : 'translator-mic-stereo',
      source: Track.Source.Microphone,
      audioPreset: useMono ? AudioPresets.speech : AudioPresets.musicStereo,
      forceStereo: !useMono,
      dtx: useMono,
      red: useMono,
    });
  }

  private async buildTranslatorTrack(params: {
    audioDeviceId?: string;
    useMono: boolean;
    useUsbInterfaceFallback: boolean;
    monoChannel: MonoInputChannel;
  }): Promise<LocalAudioTrack> {
    if (!params.useUsbInterfaceFallback) {
      // Standard capture path: keeps browser echoCancellation / noiseSuppression / autoGainControl ON
      const audioOptions: {
        echoCancellation?: boolean;
        noiseSuppression?: boolean;
        autoGainControl?: boolean;
        channelCount?: number;
        deviceId?: string;
      } = {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        channelCount: params.useMono ? 1 : 2,
      };
      if (params.audioDeviceId && params.audioDeviceId !== 'default') {
        audioOptions.deviceId = params.audioDeviceId;
      }
      const track = await createLocalAudioTrack(audioOptions);
      this.detectedInputChannels = params.useMono ? 1 : 2;
      this.callbacks.onInputChannelsDetected?.(this.detectedInputChannels);
      this.setupLocalAudioAnalyser(track.mediaStreamTrack);
      return track;
    }

    // USB Audio Interface Fallback: disable browser DSP so L/R inputs stay discrete
    const constraints: MediaTrackConstraints = {
      deviceId: params.audioDeviceId && params.audioDeviceId !== 'default' ? { ideal: params.audioDeviceId } : undefined,
      channelCount: { ideal: 2 },
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false,
    };

    let rawStream: MediaStream;
    try {
      rawStream = await navigator.mediaDevices.getUserMedia({ audio: constraints, video: false });
    } catch (e: any) {
      if (e?.name !== 'OverconstrainedError') throw e;
      console.warn('[AudioService] USB getUserMedia overconstrained, retrying with relaxed constraints:', e);
      rawStream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
        video: false,
      });
    }

    let audioCtx: AudioContext | null = null;
    let publishedTrack: LocalAudioTrack | null = null;
    try {
      const rawTrack = rawStream.getAudioTracks()[0];
      const settings = rawTrack.getSettings();
      if (settings.deviceId) {
        this.selectedAudioDeviceId = settings.deviceId;
      }

      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      try {
        audioCtx = new AudioCtx({ latencyHint: 'interactive', sampleRate: settings.sampleRate });
      } catch {
        audioCtx = new AudioCtx({ latencyHint: 'interactive' });
      }
      if (audioCtx.state === 'suspended') {
        await audioCtx.resume();
      }

      const source = audioCtx.createMediaStreamSource(rawStream);
      const inputChannels = settings.channelCount ?? source.channelCount ?? 2;
      this.detectedInputChannels = inputChannels;
      this.callbacks.onInputChannelsDetected?.(inputChannels);

      const splitter = audioCtx.createChannelSplitter(2);
      source.connect(splitter);

      const leftAnalyser = audioCtx.createAnalyser();
      const rightAnalyser = audioCtx.createAnalyser();
      leftAnalyser.fftSize = 1024;
      rightAnalyser.fftSize = 1024;
      splitter.connect(leftAnalyser, 0);
      splitter.connect(rightAnalyser, inputChannels > 1 ? 1 : 0);

      const destination = audioCtx.createMediaStreamDestination();
      let monoGain: GainNode | null = null;

      if (params.useMono) {
        monoGain = audioCtx.createGain();
        monoGain.channelCount = 1;
        monoGain.channelCountMode = 'explicit';
        monoGain.channelInterpretation = 'discrete';
        destination.channelCount = 1;
        destination.channelCountMode = 'explicit';
        destination.channelInterpretation = 'speakers';
        monoGain.connect(destination);
      } else {
        const merger = audioCtx.createChannelMerger(2);
        splitter.connect(merger, 0, 0);
        splitter.connect(merger, inputChannels > 1 ? 1 : 0, 1);
        destination.channelCount = 2;
        destination.channelCountMode = 'explicit';
        destination.channelInterpretation = 'discrete';
        merger.connect(destination);
      }

      const outTrack = destination.stream.getAudioTracks()[0];
      publishedTrack = new LocalAudioTrack(outTrack, undefined, true);

      this.rawInputStream = rawStream;
      this.audioContext = audioCtx;
      this.splitterNode = splitter;
      this.monoGainNode = monoGain;
      this.channelAnalysers = [leftAnalyser, rightAnalyser];

      if (params.useMono) {
        this.setMonoChannel(params.monoChannel);
      }

      this.startDualChannelMeters([leftAnalyser, rightAnalyser]);
      return publishedTrack;
    } catch (err) {
      publishedTrack?.stop();
      rawStream.getTracks().forEach((t) => t.stop());
      await audioCtx?.close().catch(() => {});
      throw err;
    }
  }

  private startDualChannelMeters(analysers: [AnalyserNode, AnalyserNode]): void {
    const bufs: [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>] = [
      new Float32Array(new ArrayBuffer(analysers[0].fftSize * 4)),
      new Float32Array(new ArrayBuffer(analysers[1].fftSize * 4)),
    ];
    let last = 0;

    const computeRms = (a: AnalyserNode, buf: Float32Array<ArrayBuffer>): number => {
      a.getFloatTimeDomainData(buf);
      let sum = 0;
      for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
      return Math.min(1, Math.sqrt(sum / buf.length) * 1.4);
    };

    const tick = (t: number) => {
      if (!this.channelAnalysers) return;
      if (t - last > 80) {
        last = t;
        if (this.isMicMuted) {
          this.callbacks.onChannelLevelsChange?.([0, 0]);
          this.callbacks.onAudioLevelChange?.(0);
        } else {
          const left = computeRms(analysers[0], bufs[0]);
          const right = this.detectedInputChannels > 1 ? computeRms(analysers[1], bufs[1]) : 0;
          this.callbacks.onChannelLevelsChange?.([left, right]);
          const activeLevel = this.isMonoChannel
            ? this.currentMonoChannel === 'right' && this.detectedInputChannels > 1
              ? right
              : left
            : Math.max(left, right);
          this.callbacks.onAudioLevelChange?.(activeLevel);
        }
      }
      this.animationFrameId = requestAnimationFrame(tick);
    };

    this.animationFrameId = requestAnimationFrame(tick);
  }

  private describeCaptureError(e: unknown): Error {
    if (!(e instanceof Error)) return new Error(String(e));
    switch (e.name) {
      case 'NotAllowedError':
        return new Error('Microphone permission was denied. Allow microphone access for this site and try again.');
      case 'NotReadableError':
      case 'AbortError':
        return new Error('The audio interface is busy or unavailable (another app or tab may be using it). Close other apps and try again.');
      case 'NotFoundError':
        return new Error('No microphone or audio interface was found.');
      case 'OverconstrainedError':
        return new Error('The selected audio input does not support the requested settings.');
      default:
        return e;
    }
  }

  // ==========================================================
  // AUDIENCE AUDIO PIPELINE
  // ==========================================================
  public async connectAudience(params: {
    wsUrl: string;
    token: string;
    targetAudioElement?: HTMLAudioElement | null;
    useMono?: boolean;
  }): Promise<void> {
    this.callbacks.onConnectionChange?.('connecting');
    const useMono = params.useMono !== false;
    this.isMonoChannel = useMono;

    if (params.targetAudioElement) {
      this.remoteAudioElement = params.targetAudioElement;
      this.configureAudioElement(params.targetAudioElement);
    }

    // Build progressive connection strategy:
    // - iOS/iPadOS WebKit (especially Mobile Safari 26.x) hits `could not establish pc connection`
    //   far more often with `singlePeerConnection: true`, so start with dual-PC mode and fall back
    //   to TURN/TLS relay on port 443 if direct UDP/ICE still fails.
    // - Android/Desktop keep fast `singlePeerConnection: true` first, with dual-PC and relay fallbacks.
    const isIos = isIosWebKit();
    const attempts: Array<{ singlePeerConnection: boolean; relayOnly: boolean; label: string }> = isIos
      ? [
          { singlePeerConnection: false, relayOnly: false, label: 'ios-dual-pc' },
          { singlePeerConnection: false, relayOnly: true, label: 'ios-turn-relay' },
        ]
      : [
          { singlePeerConnection: true, relayOnly: false, label: 'default-single-pc' },
          { singlePeerConnection: false, relayOnly: false, label: 'fallback-dual-pc' },
          { singlePeerConnection: false, relayOnly: true, label: 'fallback-turn-relay' },
        ];

    let lastErr: unknown = null;
    for (let i = 0; i < attempts.length; i++) {
      const attempt = attempts[i];
      try {
        await this.connectAudienceAttempt(params.wsUrl, params.token, attempt);
        return;
      } catch (err: any) {
        lastErr = err;
        const msg = String(err?.message || err || '').toLowerCase();
        const isPcOrIceError =
          msg.includes('pc connection') ||
          msg.includes('could not establish') ||
          msg.includes('ice') ||
          msg.includes('timeout');

        // Clean up failed Room before any retry (keep remoteAudioElement intact)
        this.teardownRoomOnly();

        if (!isPcOrIceError || i === attempts.length - 1) {
          break;
        }
        console.warn(`[AudioService] Audience attempt "${attempt.label}" failed (${msg}); retrying with fallback...`);
      }
    }

    this.callbacks.onConnectionChange?.('error');
    const finalErr = lastErr instanceof Error ? lastErr : new Error(String(lastErr || 'Failed to connect to live audio'));
    this.callbacks.onError?.(finalErr);
    this.cleanup();
    throw finalErr;
  }

  private teardownRoomOnly(): void {
    this.teardownOutputBoostNodes();
    this.remoteAudioTrack = null;
    if (this.room) {
      try {
        this.room.removeAllListeners();
        this.room.disconnect();
      } catch {}
      this.room = null;
    }
  }

  private async connectAudienceAttempt(
    wsUrl: string,
    token: string,
    opts: { singlePeerConnection: boolean; relayOnly: boolean; label: string }
  ): Promise<void> {
    this.room = new Room({
      adaptiveStream: true,
      singlePeerConnection: opts.singlePeerConnection,
    });

    this.setupRoomEvents();

    // Listen for incoming translator audio track
    this.room.on(RoomEvent.TrackSubscribed, (track: RemoteTrack, publication: TrackPublication, participant: RemoteParticipant) => {
      if (track.kind === Track.Kind.Audio) {
        this.attachRemoteAudioTrack(track);
      }
    });

    this.room.on(RoomEvent.TrackUnsubscribed, (track: RemoteTrack) => {
      if (track.kind === Track.Kind.Audio) {
        if (this.remoteAudioTrack === track) {
          this.remoteAudioTrack = null;
        }
        this.teardownOutputBoostNodes();
        if (this.remoteAudioElement) {
          track.detach(this.remoteAudioElement);
        }
        this.callbacks.onRemoteTrackChange?.(null);
      }
    });

    await this.room.connect(wsUrl, token, {
      peerConnectionTimeout: opts.relayOnly ? 12000 : 10000,
      rtcConfig: opts.relayOnly ? { iceTransportPolicy: 'relay' } : undefined,
    });

    // Safety net: bind any already-subscribed remote audio track (handles reconnect races)
    if (!this.remoteAudioTrack) {
      for (const p of Array.from(this.room.remoteParticipants.values())) {
        for (const pub of Array.from(p.audioTrackPublications.values())) {
          if (pub.isSubscribed && pub.track && pub.track.kind === Track.Kind.Audio) {
            this.attachRemoteAudioTrack(pub.track as RemoteTrack);
            break;
          }
        }
        if (this.remoteAudioTrack) break;
      }
    }

    // Report initial browser autoplay status (e.g. iOS Safari / WhatsApp WebView)
    if (!this.room.canPlaybackAudio) {
      this.callbacks.onAudioPlaybackBlocked?.(true);
    } else {
      this.callbacks.onAudioPlaybackBlocked?.(false);
    }

    this.callbacks.onConnectionChange?.('connected');
    this.updateParticipantCount();
  }

  // ==========================================================
  // AUDIENCE OUTPUT VOLUME & BOOST PIPELINE (0.0 – 3.0 / 300%)
  // ==========================================================
  public setOutputVolume(gain: number, muted: boolean = false): void {
    const clamped = Math.max(0, Math.min(3, Number.isFinite(gain) ? gain : 1));
    this.currentOutputGain = clamped;
    this.isOutputMuted = muted;
    this.applyOutputVolume();
  }

  public async resumeOutputAudio(): Promise<void> {
    if (this.isVolumeBoostSupported() && this.currentOutputGain > 1 && !this.isOutputMuted) {
      await this.ensureOutputBoostGraph();
      if (this.outputAudioContext && this.outputAudioContext.state === 'suspended') {
        try {
          await this.outputAudioContext.resume();
        } catch {}
      }
      this.syncOutputRouting();
    } else if (!this.isOutputMuted) {
      this.tryPlayAudioElement();
    }
  }

  private ensureOutputBoostGraph(): void {
    // Bypass Web Audio GainNode on iOS/iPadOS WebKit (outputs silence on remote WebRTC tracks & follows silent switch)
    if (!this.isVolumeBoostSupported()) return;
    if (!this.remoteAudioTrack?.mediaStreamTrack || typeof window === 'undefined') return;
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      if (!this.outputAudioContext || this.outputAudioContext.state === 'closed') {
        this.outputAudioContext = new AudioCtx({ latencyHint: 'playback' });
        this.outputAudioContext.onstatechange = () => {
          this.syncOutputRouting();
        };
      }

      if (!this.outputSourceNode) {
        const stream = new MediaStream([this.remoteAudioTrack.mediaStreamTrack]);
        this.outputSourceNode = this.outputAudioContext.createMediaStreamSource(stream);

        this.outputGainNode = this.outputAudioContext.createGain();
        this.outputGainNode.gain.value = this.isOutputMuted ? 0 : this.currentOutputGain;

        // Soft limiter prevents harsh digital clipping when boosting quiet speech up to 300%
        this.outputCompressorNode = this.outputAudioContext.createDynamicsCompressor();
        this.outputCompressorNode.threshold.value = -10;
        this.outputCompressorNode.knee.value = 12;
        this.outputCompressorNode.ratio.value = 6;
        this.outputCompressorNode.attack.value = 0.005;
        this.outputCompressorNode.release.value = 0.15;

        this.outputSourceNode.connect(this.outputGainNode);
        this.outputGainNode.connect(this.outputCompressorNode);
        this.outputCompressorNode.connect(this.outputAudioContext.destination);
      }

      if (this.outputAudioContext.state === 'suspended') {
        this.outputAudioContext.resume().then(() => this.syncOutputRouting()).catch(() => {});
      }
    } catch (err) {
      console.warn('[AudioService] Failed to initialize volume boost graph:', err);
      this.teardownOutputBoostNodes();
    }
  }

  private syncOutputRouting(): void {
    const el = this.remoteAudioElement;
    const effectiveGain = this.isOutputMuted ? 0 : this.currentOutputGain;
    const boostSupported = this.isVolumeBoostSupported();
    const boostRunning =
      boostSupported &&
      effectiveGain > 1 &&
      Boolean(this.outputGainNode) &&
      this.outputAudioContext?.state === 'running';

    if (boostRunning && this.outputGainNode && this.outputAudioContext) {
      this.outputGainNode.gain.setTargetAtTime(effectiveGain, this.outputAudioContext.currentTime, 0.03);
      // Mute raw <audio> ONLY while Web Audio boost graph is actively running (no double audio)
      if (el) {
        el.muted = true;
        el.volume = 1;
      }
    } else {
      if (this.outputGainNode && this.outputAudioContext && this.outputAudioContext.state !== 'closed') {
        this.outputGainNode.gain.setTargetAtTime(0, this.outputAudioContext.currentTime, 0.02);
      }
      if (el) {
        el.muted = this.isOutputMuted || effectiveGain === 0;
        // iOS Safari treats el.volume as read-only (1.0); setting it is safe on all browsers
        try {
          el.volume = Math.max(0, Math.min(1, effectiveGain));
        } catch {}
      }
    }
  }

  private applyOutputVolume(): void {
    const effectiveGain = this.isOutputMuted ? 0 : this.currentOutputGain;
    if (this.isVolumeBoostSupported() && effectiveGain > 1) {
      this.ensureOutputBoostGraph();
    }
    this.syncOutputRouting();
  }

  private teardownOutputBoostNodes(): void {
    if (this.outputSourceNode) {
      try {
        this.outputSourceNode.disconnect();
      } catch {}
      this.outputSourceNode = null;
    }
    if (this.outputGainNode) {
      try {
        this.outputGainNode.disconnect();
      } catch {}
      this.outputGainNode = null;
    }
    if (this.outputCompressorNode) {
      try {
        this.outputCompressorNode.disconnect();
      } catch {}
      this.outputCompressorNode = null;
    }
  }

  // ==========================================================
  // CONTROLS: MUTE / UNMUTE (PAUSE / RESUME)
  // ==========================================================
  public async muteMicrophone(): Promise<void> {
    if (this.localAudioTrack) {
      await this.localAudioTrack.mute();
      this.isMicMuted = true;
    }
  }

  public async unmuteMicrophone(): Promise<void> {
    if (this.localAudioTrack) {
      await this.localAudioTrack.unmute();
      this.isMicMuted = false;
    }
  }

  // ==========================================================
  // EVENT WIRING & PARTICIPANTS
  // ==========================================================
  private setupRoomEvents(): void {
    if (!this.room) return;

    this.room.on(RoomEvent.Reconnecting, () => {
      this.callbacks.onConnectionChange?.('reconnecting');
    });

    this.room.on(RoomEvent.Reconnected, () => {
      this.callbacks.onConnectionChange?.('connected');
      this.updateParticipantCount();
    });

    this.room.on(RoomEvent.Disconnected, (reason?: DisconnectReason) => {
      this.callbacks.onConnectionChange?.('disconnected');
      this.callbacks.onDisconnected?.(reason);
    });

    this.room.on(RoomEvent.ParticipantConnected, () => {
      this.updateParticipantCount();
    });

    this.room.on(RoomEvent.ParticipantDisconnected, () => {
      this.updateParticipantCount();
    });

    this.room.on(RoomEvent.AudioPlaybackStatusChanged, () => {
      if (!this.room) return;
      this.callbacks.onAudioPlaybackBlocked?.(!this.room.canPlaybackAudio);
    });

    // Real-time WebRTC DataChannel listener for announcements and interactive messages
    this.room.on(
      RoomEvent.DataReceived,
      (payload: Uint8Array | ArrayBuffer, participant?: RemoteParticipant, kind?: any, topic?: string) => {
        try {
          const rawBytes = payload instanceof Uint8Array ? payload : new Uint8Array(payload as ArrayBuffer);
          const text = new TextDecoder().decode(rawBytes);
          const data = JSON.parse(text);
          if (data && data.type === 'announcements_cleared') {
            this.callbacks.onAnnouncementsCleared?.(data.roomId);
            return;
          }
          if (data && (data.type === 'announcement' || topic === 'announcement' || data.message)) {
            const announcement: AnnouncementData = {
              id: data.id || `ann_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
              roomId: data.roomId,
              senderName: data.senderName || participant?.name || participant?.identity || 'Translator',
              languageCode: data.languageCode,
              message: data.message || data.text || '',
              createdAt: data.createdAt || new Date().toISOString(),
            };
            this.callbacks.onAnnouncementReceived?.(announcement);
          }
        } catch (err) {
          console.warn('[AudioService] Failed to parse received data packet:', err);
        }
      }
    );
  }

  // ==========================================================
  // INTERACTIVITY: REAL-TIME ANNOUNCEMENTS (WebRTC DataChannel)
  // ==========================================================
  public async sendAnnouncement(
    message: string,
    metadata?: {
      id?: string;
      senderName?: string;
      languageCode?: string;
      roomId?: string;
    }
  ): Promise<AnnouncementData> {
    if (!this.room || !this.room.localParticipant) {
      throw new Error('Room is not connected. Broadcast must be active to publish real-time announcements.');
    }

    const trimmed = (message || '').trim();
    if (!trimmed) {
      throw new Error('Announcement message cannot be empty');
    }

    const announcement: AnnouncementData = {
      id: metadata?.id || `ann_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      roomId: metadata?.roomId,
      senderName: metadata?.senderName || this.room.localParticipant.name || 'Translator',
      languageCode: metadata?.languageCode,
      message: trimmed,
      createdAt: new Date().toISOString(),
    };

    const payload = new TextEncoder().encode(
      JSON.stringify({
        type: 'announcement',
        ...announcement,
      })
    );

    // Reliable data transmission via LiveKit WebRTC DataChannel
    await this.room.localParticipant.publishData(payload, {
      reliable: true,
      topic: 'announcement',
    });

    return announcement;
  }

  public async clearAnnouncements(roomId?: string): Promise<void> {
    if (!this.room || !this.room.localParticipant) {
      throw new Error('Room is not connected.');
    }

    const payload = new TextEncoder().encode(
      JSON.stringify({
        type: 'announcements_cleared',
        roomId,
        clearedAt: new Date().toISOString(),
      })
    );

    await this.room.localParticipant.publishData(payload, {
      reliable: true,
      topic: 'announcement',
    });
  }

  private updateParticipantCount(): void {
    if (!this.room) return;
    // Number of remote participants in this room
    const count = this.room.remoteParticipants.size;
    this.callbacks.onParticipantCountChange?.(count);
  }

  // ==========================================================
  // REAL-TIME AUDIO VU METER (RMS Level Calculation)
  // ==========================================================
  private setupLocalAudioAnalyser(mediaStreamTrack: MediaStreamTrack): void {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      this.audioContext = new AudioCtx();
      const stream = new MediaStream([mediaStreamTrack]);
      const source = this.audioContext.createMediaStreamSource(stream);
      this.analyser = this.audioContext.createAnalyser();
      this.analyser.fftSize = 256;
      source.connect(this.analyser);

      const bufferLength = this.analyser.frequencyBinCount;
      const dataArray = new Uint8Array(bufferLength);

      const checkLevel = () => {
        if (!this.analyser || this.isMicMuted) {
          this.callbacks.onAudioLevelChange?.(0);
        } else {
          this.analyser.getByteFrequencyData(dataArray);
          let sum = 0;
          for (let i = 0; i < bufferLength; i++) {
            sum += dataArray[i];
          }
          const average = sum / bufferLength;
          const normalized = Math.min(1.0, average / 128);
          this.callbacks.onAudioLevelChange?.(normalized);
        }
        this.animationFrameId = requestAnimationFrame(checkLevel);
      };

      this.animationFrameId = requestAnimationFrame(checkLevel);
    } catch {
      // Graceful fallback if Web Audio API is restricted
    }
  }

  // ==========================================================
  // TEARDOWN & CLEANUP
  // ==========================================================
  public disconnect(): void {
    this.cleanup();
    this.callbacks.onConnectionChange?.('disconnected');
  }

  private async teardownLocalPipeline(unpublish: boolean): Promise<void> {
    if (this.animationFrameId !== null) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }

    if (this.localAudioTrack) {
      if (unpublish && this.room && this.room.state === ConnectionState.Connected) {
        try {
          await this.room.localParticipant.unpublishTrack(this.localAudioTrack, true);
        } catch {}
      }
      try {
        this.localAudioTrack.stop();
      } catch {}
      this.localAudioTrack = null;
    }

    if (this.rawInputStream) {
      try {
        this.rawInputStream.getTracks().forEach((t) => t.stop());
      } catch {}
      this.rawInputStream = null;
    }

    this.splitterNode = null;
    this.monoGainNode = null;
    this.channelAnalysers = null;
    this.analyser = null;

    if (this.audioContext && this.audioContext.state !== 'closed') {
      try {
        await this.audioContext.close();
      } catch {}
      this.audioContext = null;
    }
  }

  private cleanup(): void {
    if (this.animationFrameId !== null) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }

    if (this.audioContext && this.audioContext.state !== 'closed') {
      try {
        this.audioContext.close();
      } catch {}
      this.audioContext = null;
    }

    if (this.rawInputStream) {
      try {
        this.rawInputStream.getTracks().forEach((t) => t.stop());
      } catch {}
      this.rawInputStream = null;
    }

    this.splitterNode = null;
    this.monoGainNode = null;
    this.channelAnalysers = null;
    this.analyser = null;

    if (this.localAudioTrack) {
      try {
        this.localAudioTrack.stop();
      } catch {}
      this.localAudioTrack = null;
    }

    this.teardownOutputBoostNodes();
    this.remoteAudioTrack = null;
    if (this.outputAudioContext && this.outputAudioContext.state !== 'closed') {
      try {
        this.outputAudioContext.close();
      } catch {}
      this.outputAudioContext = null;
    }

    if (this.room) {
      try {
        this.room.disconnect();
      } catch {}
      this.room = null;
    }

    if (this.remoteAudioElement) {
      try {
        this.remoteAudioElement.pause();
        this.remoteAudioElement.srcObject = null;
      } catch {}
    }
  }
}
