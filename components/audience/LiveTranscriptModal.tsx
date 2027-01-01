'use client';

import { useEffect, useRef, useState } from 'react';
import {
  X,
  Copy,
  Check,
  RotateCcw,
  Loader2,
  AlertCircle,
  ShieldCheck,
  Subtitles,
  Minus,
  Plus,
} from 'lucide-react';
import {
  TinyAsrEngine,
  TinyAsrProgress,
  TinyAsrStatus,
  TinyAsrTranscriptState,
  formatTinyAsrTranscript,
} from '@/lib/audio/tinyasrClient';

interface LiveTranscriptModalProps {
  open: boolean;
  onClose: () => void;
  languageCode: string;
  languageName: string;
  getRemoteAudioTrack: () => MediaStreamTrack | null;
  trackVersion: number;
}

const FONT_SIZES = ['text-xs', 'text-sm', 'text-base', 'text-lg', 'text-xl'];

export default function LiveTranscriptModal({
  open,
  onClose,
  languageCode,
  languageName,
  getRemoteAudioTrack,
  trackVersion,
}: LiveTranscriptModalProps) {
  const [status, setStatus] = useState<TinyAsrStatus>('initializing');
  const [statusMsg, setStatusMsg] = useState<string>('Preparing offline captions...');
  const [progress, setProgress] = useState<TinyAsrProgress | null>(null);
  const [transcript, setTranscript] = useState<TinyAsrTranscriptState>({
    paragraphs: [[]],
    openWords: [],
    tailWords: [],
  });
  const [copied, setCopied] = useState(false);
  const [fontIdx, setFontIdx] = useState(2); // text-base
  const [isFollowing, setIsFollowing] = useState(true);

  const engineRef = useRef<TinyAsrEngine | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const autoScrollRef = useRef(true);
  const isProgrammaticScrollRef = useRef(false);
  const getTrackRef = useRef(getRemoteAudioTrack);
  getTrackRef.current = getRemoteAudioTrack;

  const scrollToLatest = (smooth = false) => {
    const el = scrollRef.current;
    if (!el) return;
    isProgrammaticScrollRef.current = true;
    if (smooth && endRef.current) {
      endRef.current.scrollIntoView({ block: 'end', behavior: 'smooth' });
    } else {
      el.scrollTop = el.scrollHeight;
    }
    requestAnimationFrame(() => {
      if (scrollRef.current) {
        scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
      }
      isProgrammaticScrollRef.current = false;
    });
  };

  // Boot & tear down TinyASR engine strictly with modal lifecycle
  useEffect(() => {
    if (!open) return;

    let cancelled = false;
    autoScrollRef.current = true;
    setIsFollowing(true);
    setStatus('initializing');
    setStatusMsg('Preparing offline captions...');
    setProgress(null);
    setTranscript({ paragraphs: [[]], openWords: [], tailWords: [] });

    const engine = new TinyAsrEngine({
      onStatus: (nextStatus, msg) => {
        if (cancelled) return;
        setStatus(nextStatus);
        if (msg) setStatusMsg(msg);
      },
      onProgress: (p) => {
        if (cancelled) return;
        setProgress(p);
      },
      onTranscript: (state) => {
        if (cancelled) return;
        setTranscript(state);
      },
      onError: (msg) => {
        if (cancelled) return;
        setStatusMsg(msg);
      },
    });
    engineRef.current = engine;

    (async () => {
      const ok = await engine.initialize(languageCode, languageName);
      if (cancelled || !ok) return;
      const track = getTrackRef.current();
      await engine.attachTrack(track);
    })();

    return () => {
      cancelled = true;
      engine.destroy();
      engineRef.current = null;
    };
  }, [open, languageCode, languageName]);

  // Re-attach LiveKit remote track when translator audio connects/reconnects
  useEffect(() => {
    if (!open || !engineRef.current?.isEngineReady()) return;
    const track = getTrackRef.current();
    engineRef.current.attachTrack(track);
  }, [open, trackVersion]);

  // Auto-scroll reliably to keep the latest lines visible whenever text or font size updates
  useEffect(() => {
    if (!open || !autoScrollRef.current) return;
    scrollToLatest(false);
  }, [open, transcript, fontIdx]);

  // Also follow height growth from wrapped lines (e.g. Indic scripts, window resize, mobile keyboard)
  useEffect(() => {
    if (!open || !contentRef.current || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      if (autoScrollRef.current) {
        scrollToLatest(false);
      }
    });
    ro.observe(contentRef.current);
    return () => ro.disconnect();
  }, [open]);

  const handleScroll = () => {
    if (isProgrammaticScrollRef.current) return;
    const el = scrollRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const atBottom = distanceFromBottom <= 80;
    autoScrollRef.current = atBottom;
    setIsFollowing(atBottom);
  };

  const handleJumpToLatest = () => {
    autoScrollRef.current = true;
    setIsFollowing(true);
    scrollToLatest(true);
  };

  const handleCopy = async () => {
    const text = engineRef.current?.getPlainText() || '';
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };

  const handleClear = () => {
    autoScrollRef.current = true;
    setIsFollowing(true);
    engineRef.current?.clearTranscript();
  };

  if (!open) return null;

  const finalizedParagraphs = transcript.paragraphs
    .map((p) => formatTinyAsrTranscript(p).trim())
    .filter(Boolean);
  const openText = formatTinyAsrTranscript(transcript.openWords);
  const tailText = formatTinyAsrTranscript(transcript.tailWords);
  const hasAnyText = finalizedParagraphs.length > 0 || openText.length > 0 || tailText.length > 0;
  const isBusy = status === 'initializing' || status === 'downloading' || status === 'loading';
  const progressPct =
    progress && progress.totalBytes > 0
      ? Math.min(100, Math.round((progress.loadedBytes / progress.totalBytes) * 100))
      : null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Live Transcript"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-slate-900 border border-slate-800 rounded-t-3xl sm:rounded-3xl w-full max-w-xl max-h-[82vh] flex flex-col shadow-2xl overflow-hidden text-left">
        {/* Header */}
        <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between gap-2 bg-slate-950/60">
          <div className="flex items-center space-x-2 min-w-0">
            <div className="p-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex-shrink-0">
              <Subtitles className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center space-x-2">
                <h2 className="text-sm font-bold text-white truncate">Live Transcript</h2>
                <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-slate-800 text-emerald-300 border border-slate-700 flex-shrink-0">
                  {languageName}
                </span>
              </div>
              <div className="flex items-center space-x-1 text-[10px] text-slate-400">
                <ShieldCheck className="w-3 h-3 text-emerald-400" />
                <span>Offline on-device (TinyASR) • Audio never leaves your device</span>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition flex-shrink-0"
            aria-label="Close live transcript"
            title="Close and stop offline captions"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Status / Progress Bar */}
        <div className="px-4 py-2 border-b border-slate-800/80 bg-slate-950/40 space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="flex items-center space-x-1.5 text-slate-300 min-w-0">
              {isBusy && <Loader2 className="w-3.5 h-3.5 text-emerald-400 animate-spin flex-shrink-0" />}
              {status === 'listening' && (
                <span className="w-2 h-2 rounded-full bg-emerald-400 flex-shrink-0" />
              )}
              {(status === 'error' || status === 'unsupported') && (
                <AlertCircle className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />
              )}
              <span className="truncate">{statusMsg}</span>
            </span>
            {progress && (
              <span className="font-mono text-[10px] text-emerald-300 flex-shrink-0 tabular-nums">
                {(progress.loadedBytes / 1e6).toFixed(1)}
                {progress.totalBytes > 0 ? ` / ${(progress.totalBytes / 1e6).toFixed(1)} MB` : ' MB'}
              </span>
            )}
          </div>
          {progress && (
            <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-emerald-400 transition-all duration-150"
                style={{ width: `${progressPct ?? 15}%` }}
              />
            </div>
          )}
        </div>

        {/* Transcript Body */}
        <div className="relative flex-1 min-h-[200px] max-h-[52vh] flex flex-col overflow-hidden">
          <div
            ref={scrollRef}
            onScroll={handleScroll}
            className={`flex-1 overflow-y-auto p-4 sm:p-5 pb-6 space-y-3 leading-relaxed ${FONT_SIZES[fontIdx]}`}
          >
            <div ref={contentRef}>
              {status === 'error' || status === 'unsupported' ? (
                <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs sm:text-sm space-y-1">
                  <p className="font-semibold">
                    {status === 'unsupported' ? 'Not Supported on This Device/Language' : 'Transcription Error'}
                  </p>
                  <p className="text-amber-200/85">{statusMsg}</p>
                </div>
              ) : !hasAnyText ? (
                <div className="py-10 text-center space-y-2">
                  {isBusy ? (
                    <>
                      <Loader2 className="w-6 h-6 text-emerald-400 animate-spin mx-auto" />
                      <p className="text-xs text-slate-400">
                        {status === 'downloading'
                          ? 'First-time setup downloads a compact offline speech model (~30–38 MB) and caches it in your browser.'
                          : 'Loading your offline speech engine...'}
                      </p>
                    </>
                  ) : (
                    <p className="text-xs sm:text-sm text-slate-400">
                      {status === 'listening'
                        ? 'Listening for speech from the translator...'
                        : 'Waiting for the live translator audio stream...'}
                    </p>
                  )}
                </div>
              ) : (
                <div className="space-y-3 text-slate-100 break-words">
                  {finalizedParagraphs.map((para, i) => (
                    <p key={i} className="leading-relaxed">
                      {para}
                    </p>
                  ))}
                  {(openText || tailText) && (
                    <p className="leading-relaxed">
                      {openText && <span className="text-emerald-100">{openText}</span>}
                      {tailText && (
                        <span className="text-slate-400">
                          {openText ? ' ' : ''}
                          {tailText}
                        </span>
                      )}
                    </p>
                  )}
                </div>
              )}
              <div ref={endRef} className="h-2" />
            </div>
          </div>

          {!isFollowing && hasAnyText && (
            <button
              type="button"
              onClick={handleJumpToLatest}
              className="absolute bottom-3 left-1/2 -translate-x-1/2 px-3 py-1.5 rounded-full bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-bold text-[11px] shadow-lg transition"
            >
              ↓ Jump to latest
            </button>
          )}
        </div>

        {/* Footer Toolbar */}
        <div className="px-4 py-2.5 border-t border-slate-800 bg-slate-950/60 flex items-center justify-between gap-2">
          <div className="flex items-center space-x-1">
            <button
              type="button"
              onClick={() => setFontIdx((i) => Math.max(0, i - 1))}
              disabled={fontIdx === 0}
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 transition"
              title="Smaller text"
              aria-label="Decrease text size"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setFontIdx((i) => Math.min(FONT_SIZES.length - 1, i + 1))}
              disabled={fontIdx === FONT_SIZES.length - 1}
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 transition"
              title="Larger text"
              aria-label="Increase text size"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex items-center space-x-2">
            <button
              type="button"
              onClick={handleClear}
              disabled={!hasAnyText}
              className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-300 text-xs font-semibold flex items-center space-x-1 transition"
              title="Clear transcript"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Clear</span>
            </button>
            <button
              type="button"
              onClick={handleCopy}
              disabled={!hasAnyText}
              className="px-3 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 disabled:opacity-40 text-emerald-300 border border-emerald-500/30 text-xs font-semibold flex items-center space-x-1 transition"
              title="Copy transcript text"
            >
              {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
