'use client';

import { useEffect, useState, useRef, useCallback } from 'react';
import { useParams } from 'next/navigation';
import dynamic from 'next/dynamic';
import {
  Headphones,
  Volume2,
  VolumeX,
  Radio,
  Globe,
  AlertCircle,
  Loader2,
  Users,
  CheckCircle2,
  Lock,
  ArrowRight,
  LogOut,
  RotateCcw,
  Megaphone,
  Bell,
  ChevronDown,
  ChevronUp,
  Sparkles,
  MessageSquare,
  Sun,
  Subtitles,
} from 'lucide-react';
import { AudioService, AudioConnectionStatus, AnnouncementData, isIosWebKit } from '@/lib/audio/AudioService';
import { useWakeLock, useMediaSession } from '@/lib/audio/useWakeLock';

const LiveTranscriptModal = dynamic(
  () => import('@/components/audience/LiveTranscriptModal'),
  { ssr: false }
);

interface LanguageOption {
  id: string;
  languageName: string;
  languageCode: string;
  roomId: string;
  roomStatus: string;
}

interface AudienceListenClientProps {
  liveTranscriptEnabled?: boolean;
}

export default function AudienceListenPage({
  liveTranscriptEnabled = false,
}: AudienceListenClientProps) {
  const params = useParams();
  const eventToken = params?.eventToken as string;

  // Event & Language Selection State
  const [loadingEvent, setLoadingEvent] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [eventData, setEventData] = useState<{
    id: string;
    title: string;
    description?: string;
    status: string;
    useMono?: boolean;
    organization?: { id: string; name: string; logo_url?: string } | null;
  } | null>(null);

  // Available languages during selection (purged once locked)
  const [availableLanguages, setAvailableLanguages] = useState<LanguageOption[]>([]);
  const [pendingSelection, setPendingSelection] = useState<LanguageOption | null>(null);

  // Strict Language Lock State
  const [isLanguageLocked, setIsLanguageLocked] = useState(false);
  const [lockedLanguage, setLockedLanguage] = useState<LanguageOption | null>(null);

  // Audio Connection State
  const [connectingAudio, setConnectingAudio] = useState(false);
  const [audioConnected, setAudioConnected] = useState(false);
  const [audioState, setAudioState] = useState<AudioConnectionStatus>('idle');
  const [volume, setVolume] = useState<number>(1);
  const [isMuted, setIsMuted] = useState(false);

  // Detect iOS/iPadOS WebKit (hardware volume buttons control loudness; Web Audio boost bypassed for reliability)
  useEffect(() => {
    setIsIosDevice(isIosWebKit());
  }, []);

  // Restore audience member's saved volume/boost level (up to 300% on non-iOS browsers)
  useEffect(() => {
    try {
      const saved = localStorage.getItem('vocnix_audience_volume');
      if (saved) {
        const parsed = parseFloat(saved);
        if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 3) {
          setVolume(isIosWebKit() ? Math.min(1, parsed) : parsed);
        }
      }
    } catch {}
  }, []);
  const [hasRemoteTrack, setHasRemoteTrack] = useState(false);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const [isIosDevice, setIsIosDevice] = useState(false);
  const [remoteTrackVersion, setRemoteTrackVersion] = useState(0);
  const [isTranscriptOpen, setIsTranscriptOpen] = useState(false);
  const [listenerCount, setListenerCount] = useState<number>(0);
  const [isExiting, setIsExiting] = useState<boolean>(false);
  const [hasExited, setHasExited] = useState<boolean>(false);
  const [wakeLockEnabled, setWakeLockEnabled] = useState<boolean>(true);

  // Interactivity: Announcements & Live Updates
  const [announcements, setAnnouncements] = useState<AnnouncementData[]>([]);
  const [isAnnouncementExpanded, setIsAnnouncementExpanded] = useState<boolean>(true);
  const [newAnnouncementAlert, setNewAnnouncementAlert] = useState<AnnouncementData | null>(null);

  const audioElementRef = useRef<HTMLAudioElement | null>(null);
  const audioServiceRef = useRef<AudioService | null>(null);
  const sessionKeyRef = useRef<string>('');
  const lockedRoomRef = useRef<string | null>(null);

  // Always keep AudioService synced with the mounted <audio> element (fixes auto-connect null-ref race)
  const handleAudioElementRef = useCallback((el: HTMLAudioElement | null) => {
    audioElementRef.current = el;
    if (el) {
      audioServiceRef.current?.setRemoteAudioElement(el);
    }
  }, []);

  // Keep mobile screen awake while actively listening (user-toggleable to save battery)
  // & advertise Media Session so background playback continues when display sleeps
  const { isSupported: isWakeLockSupported, isActive: isWakeLockActive } = useWakeLock(
    audioConnected && !hasExited && wakeLockEnabled
  );
  useMediaSession({
    enabled: audioConnected && !hasExited,
    title: eventData?.title || 'Live Translation',
    artist: lockedLanguage?.languageName ? `${lockedLanguage.languageName} Channel` : 'VocNix Live Audio',
    album: eventData?.organization?.name || 'VocNix',
    playbackState: isMuted ? 'paused' : 'playing',
  });

  useEffect(() => {
    lockedRoomRef.current = lockedLanguage?.roomId || null;
  }, [lockedLanguage]);

  // 1. Initial Load: Fetch event metadata and check for existing language lock
  useEffect(() => {
    async function initAudiencePage() {
      if (!eventToken) return;

      try {
        setLoadingEvent(true);
        setError(null);

        const searchStr = typeof window !== 'undefined' ? window.location.search : '';
        const res = await fetch(`/api/audience/event/${eventToken}${searchStr}`, { cache: 'no-store' });
        const data = await res.json();

        if (!res.ok || !data.success) {
          setError(data.error || 'Failed to load live event');
          setLoadingEvent(false);
          return;
        }

        setEventData(data.event);
        const langs: LanguageOption[] = data.languages || [];

        // Check if URL specifies a language or room directly from the translator's share link
        const urlParams = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
        const queryLang = urlParams?.get('lang');
        const queryRoom = urlParams?.get('room');

        let matchedLang: LanguageOption | undefined;

        // Priority 1: Explicit language link shared by translator (?lang=ta, ?lang=hi, ?lang=te, ?lang=ml)
        if (queryLang) {
          matchedLang = langs.find(
            (l) =>
              l.languageCode.toLowerCase() === queryLang.toLowerCase() ||
              l.languageName.toLowerCase() === queryLang.toLowerCase()
          );
        } else if (queryRoom) {
          matchedLang = langs.find((l) => l.roomId === queryRoom);
        }

        // Priority 2: Established lock from server cookie or local storage
        if (!matchedLang) {
          const localLockedRoomId = typeof window !== 'undefined'
            ? localStorage.getItem('vocnix_locked_room_' + eventToken)
            : null;
          const targetLockedRoomId = data.lockedRoomId || localLockedRoomId;
          if (targetLockedRoomId) {
            matchedLang = langs.find((l) => l.roomId === targetLockedRoomId);
          }
        }

        if (matchedLang) {
          // Strictly lock and purge all other languages from client memory
          if (typeof window !== 'undefined') {
            localStorage.setItem('vocnix_locked_room_' + eventToken, matchedLang.roomId);
            localStorage.setItem('vocnix_locked_lang_' + eventToken, matchedLang.languageCode);
          }
          setLockedLanguage(matchedLang);
          setIsLanguageLocked(true);
          setAvailableLanguages([matchedLang]);
          setLoadingEvent(false);
          connectToAudioRoom(matchedLang);
          return;
        }

        // Language selection required: Present all languages
        setAvailableLanguages(langs);
        if (langs.length > 0) {
          setPendingSelection(langs[0]);
        }

        setLoadingEvent(false);
      } catch (err: any) {
        setError(err.message || 'Error connecting to event service');
        setLoadingEvent(false);
      }
    }

    initAudiencePage();
  }, [eventToken]);

  // Gentle notification sound using Web Audio API (two-tone chime)
  const playAnnouncementChime = () => {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, now); // D5
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.15); // A5
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.35);
    } catch {}
  };

  // 2. Helper to get or lazily initialize AudioService
  const getAudioService = () => {
    if (!audioServiceRef.current) {
      audioServiceRef.current = new AudioService({
        onConnectionChange: (status) => {
          setAudioState(status);
          if (status === 'connected') {
            setAudioConnected(true);
          } else if (status === 'disconnected' || status === 'error') {
            setAudioConnected(false);
          }
        },
        onParticipantCountChange: (count) => {
          if (count > 0) {
            setListenerCount((prev) => Math.max(prev, count));
          }
        },
        onRemoteTrackChange: (track) => {
          setHasRemoteTrack(Boolean(track));
          setRemoteTrackVersion((v) => v + 1);
        },
        onAudioPlaybackBlocked: (blocked) => {
          setAudioBlocked(blocked);
        },
        onAnnouncementReceived: (ann) => {
          let added = false;
          setAnnouncements((prev) => {
            const annTime = new Date(ann.createdAt).getTime();
            const isDup = prev.some(
              (a) =>
                a.id === ann.id ||
                (a.message === ann.message &&
                  Math.abs(new Date(a.createdAt).getTime() - annTime) < 10000)
            );
            if (isDup) return prev;
            added = true;
            return [...prev, ann];
          });
          if (added) {
            setNewAnnouncementAlert(ann);
            playAnnouncementChime();
            setTimeout(() => setNewAnnouncementAlert(null), 7000);
          }
        },
        onAnnouncementsCleared: () => {
          setAnnouncements([]);
          setNewAnnouncementAlert(null);
        },
        onError: (err) => {
          setError(err.message);
        },
      });
    }
    return audioServiceRef.current;
  };

  // Sync announcements for the locked room: initial load, foreground return, and adaptive fallback polling
  // (15s while LiveKit DataChannel is connected, 5s when disconnected)
  useEffect(() => {
    if (!lockedLanguage?.roomId) return;
    const targetRoomId = lockedLanguage.roomId;
    let isMounted = true;
    let isInitialLoad = true;

    const syncAnnouncements = async () => {
      try {
        const res = await fetch(`/api/rooms/${targetRoomId}/announcements`, { cache: 'no-store' });
        if (!res.ok) return;
        const data = await res.json();
        if (!isMounted || !data.success || !Array.isArray(data.announcements)) return;

        const incoming: AnnouncementData[] = data.announcements.map((a: any) => ({
          id: a.id,
          roomId: a.room_id || a.roomId,
          senderName: a.sender_name || a.senderName || 'Translator',
          languageCode: a.language_code || a.languageCode,
          message: a.message,
          createdAt: a.created_at || a.createdAt,
        }));

        let newlyMissed: AnnouncementData | null = null;
        setAnnouncements((prev) => {
          const prevIds = new Set(prev.map((p) => p.id));
          const newItems = incoming.filter(
            (inc) =>
              !prevIds.has(inc.id) &&
              !prev.some(
                (p) =>
                  p.message === inc.message &&
                  Math.abs(new Date(p.createdAt).getTime() - new Date(inc.createdAt).getTime()) < 10000
              )
          );

          if (newItems.length > 0) {
            if (!isInitialLoad) {
              newlyMissed = newItems[newItems.length - 1];
            }
            return incoming;
          }

          if (prev.length !== incoming.length) {
            return incoming;
          }

          return prev;
        });

        if (newlyMissed) {
          setNewAnnouncementAlert(newlyMissed);
          playAnnouncementChime();
          setTimeout(() => setNewAnnouncementAlert(null), 7000);
        }

        isInitialLoad = false;
      } catch {
        // network resilience
      }
    };

    syncAnnouncements();
    const pollMs = audioConnected ? 45000 : 15000;
    const intervalTimer = setInterval(() => {
      if (document.visibilityState === 'visible') {
        syncAnnouncements();
      }
    }, pollMs);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        syncAnnouncements();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      isMounted = false;
      clearInterval(intervalTimer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [lockedLanguage?.roomId, audioConnected]);

  useEffect(() => {
    const service = getAudioService();

    return () => {
      // Clean leave notification
      const roomId = lockedRoomRef.current;
      const sKey = sessionKeyRef.current;
      if (roomId && sKey) {
        const payload = JSON.stringify({ roomId, sessionKey: sKey });
        if (typeof navigator !== 'undefined' && navigator.sendBeacon) {
          navigator.sendBeacon('/api/audience/leave', new Blob([payload], { type: 'application/json' }));
        } else {
          fetch('/api/audience/leave', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: payload,
            keepalive: true,
          }).catch(() => {});
        }
      }
      service.disconnect();
    };
  }, []);

  // 3. Tab close browser unload cleanup via sendBeacon
  useEffect(() => {
    const handleLeave = () => {
      const roomId = lockedRoomRef.current;
      const sKey = sessionKeyRef.current;
      if (roomId && sKey) {
        const payload = JSON.stringify({ roomId, sessionKey: sKey });
        if (typeof navigator !== 'undefined' && navigator.sendBeacon) {
          navigator.sendBeacon('/api/audience/leave', new Blob([payload], { type: 'application/json' }));
        } else {
          fetch('/api/audience/leave', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: payload,
            keepalive: true,
          }).catch(() => {});
        }
      }
    };

    window.addEventListener('beforeunload', handleLeave);
    window.addEventListener('pagehide', handleLeave);
    return () => {
      window.removeEventListener('beforeunload', handleLeave);
      window.removeEventListener('pagehide', handleLeave);
    };
  }, []);

  // 4. Authoritative listener count sync via jittered 30s heartbeat (heartbeat returns live listener count)
  //    Reduces per-listener polling by ~10x for Supabase Free & Vercel scalability.
  useEffect(() => {
    if (!lockedLanguage?.roomId || !audioConnected) return;

    const syncStatsOnce = async () => {
      try {
        const res = await fetch(`/api/rooms/${lockedLanguage.roomId}/stats`);
        const data = await res.json();
        if (data.success && typeof data.listenerCount === 'number') {
          setListenerCount(data.listenerCount);
        }
      } catch {}
    };

    const sendHeartbeat = async () => {
      try {
        if (!sessionKeyRef.current) return;
        const res = await fetch('/api/audience/heartbeat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            roomId: lockedLanguage.roomId,
            sessionKey: sessionKeyRef.current,
          }),
        });
        const data = await res.json();
        if (data.success && typeof data.listeners === 'number') {
          setListenerCount(data.listeners);
        }
      } catch {}
    };

    syncStatsOnce();

    // Jittered 30s heartbeat (27s–33s) to spread concurrent listeners smoothly across time
    let heartbeatTimer: ReturnType<typeof setTimeout> | null = null;
    let isCancelled = false;
    const scheduleNextHeartbeat = () => {
      const jitterMs = Math.floor(Math.random() * 6000) - 3000; // ±3s
      heartbeatTimer = setTimeout(async () => {
        if (isCancelled) return;
        await sendHeartbeat();
        if (!isCancelled) scheduleNextHeartbeat();
      }, 30000 + jitterMs);
    };
    scheduleNextHeartbeat();

      // Resume playback, boost AudioContext & refresh stats/heartbeat when returning from background on mobile
    const handleVisibilityReturn = () => {
      if (document.visibilityState === 'visible') {
        if (audioElementRef.current) {
          audioServiceRef.current?.setRemoteAudioElement(audioElementRef.current);
          if (audioElementRef.current.paused && !isMuted) {
            audioElementRef.current.play().catch(() => setAudioBlocked(true));
          }
        }
        audioServiceRef.current?.resumeOutputAudio();
        syncStatsOnce();
        sendHeartbeat();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityReturn);

    return () => {
      isCancelled = true;
      document.removeEventListener('visibilitychange', handleVisibilityReturn);
      if (heartbeatTimer) clearTimeout(heartbeatTimer);
    };
  }, [lockedLanguage?.roomId, audioConnected, isMuted]);

  // Persistent unique listener key across disconnects, refreshes, tabs & WhatsApp reopens
  const getPersistentSessionKey = () => {
    if (typeof window === 'undefined') return '';
    const storageKey = `vocnix_aud_uid_${eventToken}`;
    const cookieName = `vocnix_aud_uid_${eventToken}`;
    let sKey: string | null = null;

    try {
      sKey = localStorage.getItem(storageKey);
    } catch {}

    if (!sKey && typeof document !== 'undefined') {
      const match = document.cookie
        .split('; ')
        .find((row) => row.startsWith(`${cookieName}=`));
      if (match) {
        sKey = decodeURIComponent(match.split('=')[1] || '').trim() || null;
      }
    }

    if (!sKey) {
      sKey = 'aud_' + Math.random().toString(36).substring(2, 10) + '_' + Date.now().toString(36);
    }

    try {
      localStorage.setItem(storageKey, sKey);
    } catch {}
    try {
      const secureAttr = window.location.protocol === 'https:' ? '; Secure' : '';
      document.cookie = `${cookieName}=${encodeURIComponent(sKey)}; Max-Age=2592000; Path=/; SameSite=Lax${secureAttr}`;
    } catch {}

    return sKey;
  };

  const isConnectingRef = useRef(false);

  // 5. Connect to the validated, locked room
  const connectToAudioRoom = async (targetLang: LanguageOption) => {
    if (!targetLang?.roomId) return;
    if (isConnectingRef.current) return;
    isConnectingRef.current = true;

    try {
      setConnectingAudio(true);
      setError(null);

      // Request audience token from server (validates and sets server-side cookie lock)
      const sKey = getPersistentSessionKey();
      sessionKeyRef.current = sKey;

      const res = await fetch('/api/livekit/audience-token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          eventToken,
          roomId: targetLang.roomId,
          languageCode: targetLang.languageCode,
          sessionKey: sKey,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        setError(data.error || 'Failed to authenticate language channel');
        setConnectingAudio(false);
        return;
      }

      sessionKeyRef.current = data.sessionKey;
      setListenerCount(data.room?.listeners || 1);

      // Connect WebRTC Audio Engine
      let resolvedWsUrl = data.wsUrl;
      if (typeof window !== 'undefined' && window.location.hostname === 'localhost' && resolvedWsUrl.includes('127.0.0.1')) {
        resolvedWsUrl = resolvedWsUrl.replace('127.0.0.1', 'localhost');
      }

      const service = getAudioService();
      const useMono = data.room?.useMono !== false && eventData?.useMono !== false;
      await service.connectAudience({
        wsUrl: resolvedWsUrl,
        token: data.token,
        targetAudioElement: audioElementRef.current,
        useMono,
      });

      // Browser Autoplay: Apply volume/boost level and attempt playback (shows tap-to-enable banner if blocked)
      if (audioElementRef.current) {
        service.setRemoteAudioElement(audioElementRef.current);
      }
      service.setOutputVolume(volume, isMuted);
      if (audioElementRef.current && !isMuted) {
        audioElementRef.current.volume = Math.min(1, volume);
        try {
          await audioElementRef.current.play();
          setAudioBlocked(false);
        } catch {
          setAudioBlocked(true);
        }
      }
      await service.resumeOutputAudio();

      setConnectingAudio(false);
      isConnectingRef.current = false;
    } catch (err: any) {
      setError(err.message || 'Failed to connect to live audio stream');
      setConnectingAudio(false);
      isConnectingRef.current = false;
    }
  };

  // 6. Confirm Language Selection (Step 1 -> Step 2)
  const handleConfirmLanguageSelection = async () => {
    if (!pendingSelection) return;

    // Prime <audio> element synchronously inside the user tap gesture (critical for iOS Safari / WhatsApp WebView)
    if (audioElementRef.current) {
      audioElementRef.current.setAttribute('playsinline', '');
      audioElementRef.current.setAttribute('webkit-playsinline', '');
      audioElementRef.current.muted = false;
      audioElementRef.current.play().catch(() => {});
    }

    // Persist choice in localStorage
    if (typeof window !== 'undefined') {
      localStorage.setItem('vocnix_locked_room_' + eventToken, pendingSelection.roomId);
      localStorage.setItem('vocnix_locked_lang_' + eventToken, pendingSelection.languageCode);
    }

    // Permanently lock language and purge all other languages from client state
    setLockedLanguage(pendingSelection);
    setIsLanguageLocked(true);
    setAvailableLanguages([pendingSelection]);

    // Connect audio stream
    await connectToAudioRoom(pendingSelection);
  };

  const handleEnableAudioTap = async () => {
    const service = getAudioService();
    if (audioElementRef.current) {
      service.setRemoteAudioElement(audioElementRef.current);
    }
    const ok = await service.unlockAudioPlayback();
    setAudioBlocked(!ok);
    if (ok && isMuted) setIsMuted(false);
  };

  const handleVolumeChange = (newVol: number) => {
    const clamped = Math.max(0, Math.min(3, newVol));
    setVolume(clamped);
    const shouldUnmute = clamped > 0 && isMuted;
    if (shouldUnmute) setIsMuted(false);
    const effectiveMuted = clamped === 0 ? true : shouldUnmute ? false : isMuted;
    audioServiceRef.current?.setOutputVolume(clamped, effectiveMuted);
    try {
      localStorage.setItem('vocnix_audience_volume', String(clamped));
    } catch {}
  };


  // 7. Exit / Leave Session handler
  const handleExitSession = async () => {
    if (isExiting) return;
    setIsExiting(true);

    const roomId = lockedRoomRef.current || lockedLanguage?.roomId;
    const sKey = sessionKeyRef.current;

    try {
      // 1. Disconnect audio immediately
      setIsTranscriptOpen(false);
      if (audioServiceRef.current) {
        audioServiceRef.current.disconnect();
      }
      setAudioConnected(false);
      setAudioState('idle');
      setHasRemoteTrack(false);

      // 2. Notify backend to decrement listener count immediately
      if (roomId && sKey) {
        await fetch('/api/audience/leave', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ roomId, sessionKey: sKey, eventToken }),
        }).catch(() => {});
      }

      // 3. Clear room lock only (preserve persistent listener ID so rejoin counts as the same user)
      if (typeof window !== 'undefined') {
        localStorage.removeItem('vocnix_locked_room_' + eventToken);
        localStorage.removeItem('vocnix_locked_lang_' + eventToken);
        sessionStorage.removeItem('vocnix_audience_session_' + eventToken);
      }

      // 4. Display Thanks for Listening screen
      setHasExited(true);
      setIsLanguageLocked(false);
      setLockedLanguage(null);

      // Refresh available languages list from event
      const searchStr = typeof window !== 'undefined' ? window.location.search : '';
      const res = await fetch(`/api/audience/event/${eventToken}${searchStr}`, { cache: 'no-store' });
      const data = await res.json();
      if (data.success && data.languages) {
        setAvailableLanguages(data.languages);
        if (data.languages.length > 0) {
          setPendingSelection(data.languages[0]);
        }
      }
    } catch (err: any) {
      console.error('Exit error:', err);
      setIsLanguageLocked(false);
      setLockedLanguage(null);
    } finally {
      setIsExiting(false);
    }
  };

  const toggleMute = () => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    audioServiceRef.current?.setOutputVolume(volume, nextMuted);
    if (!nextMuted && audioBlocked) {
      audioServiceRef.current?.unlockAudioPlayback().then((ok) => setAudioBlocked(!ok));
    }
  };

  // Persistent hidden <audio> element stays mounted across ALL views (loading, selection, locked, exited)
  // so auto-connect on ?lang= links never hits a null ref on iOS Safari / Android / Desktop.
  const persistentAudioTag = (
    <audio ref={handleAudioElementRef} playsInline autoPlay className="hidden" />
  );

  if (hasExited) {
    return (
      <>
        {persistentAudioTag}
        <div className="max-w-md mx-auto my-12 p-8 sm:p-10 bg-slate-900 border border-slate-800 rounded-3xl text-center space-y-6 shadow-xl relative overflow-hidden">

        {/* Organization Logo or Icon */}
        {eventData?.organization?.logo_url ? (
          <div className="w-20 h-20 rounded-2xl bg-slate-950 border border-slate-800 p-2.5 mx-auto flex items-center justify-center overflow-hidden shadow-lg">
            <img
              src={eventData.organization.logo_url}
              alt={eventData.organization.name || 'Organization Logo'}
              className="w-full h-full object-contain"
            />
          </div>
        ) : (
          <div className="w-16 h-16 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 mx-auto flex items-center justify-center shadow-inner">
            <CheckCircle2 className="w-8 h-8" />
          </div>
        )}

        <div className="space-y-2">
          <div className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-semibold">
            <Headphones className="w-3.5 h-3.5" />
            <span>Broadcast Exited</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
            Thanks for Listening!
          </h1>
          <p className="text-sm text-slate-400 max-w-sm mx-auto">
            You have successfully exited the live audio broadcast for{' '}
            <span className="text-slate-200 font-semibold">{eventData?.title || 'this event'}</span>.
          </p>
        </div>

        <div className="pt-2">
          <button
            onClick={() => {
              setHasExited(false);
              setIsLanguageLocked(false);
              setLockedLanguage(null);
            }}
            className="inline-flex items-center justify-center space-x-2 px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white text-xs font-semibold border border-slate-700 transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Rejoin Session</span>
          </button>
        </div>
      </div>
      </>
    );
  }

  if (loadingEvent) {
    return (
      <>
        {persistentAudioTag}
        <div className="min-h-[75vh] flex flex-col items-center justify-center space-y-4">
          <Loader2 className="w-10 h-10 text-emerald-400 animate-spin" />
          <p className="text-slate-400 text-sm">Joining event audio channel...</p>
        </div>
      </>
    );
  }

  if (error && !eventData && !isLanguageLocked) {
    return (
      <>
        {persistentAudioTag}
        <div className="max-w-md mx-auto my-16 p-8 bg-slate-900/90 border border-red-500/30 rounded-3xl text-center space-y-4">
          <AlertCircle className="w-12 h-12 text-red-400 mx-auto" />
          <h2 className="text-xl font-bold text-white">Event Unavailable</h2>
          <p className="text-sm text-slate-300">{error}</p>
        </div>
      </>
    );
  }

  return (
    <>
      {persistentAudioTag}
      <div className="max-w-xl mx-auto px-4 py-8 sm:py-12 space-y-6">

      {/* Global Event Header */}
      <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-7 text-center space-y-4 shadow-xl">
        {/* Organization Logo */}
        {eventData?.organization?.logo_url ? (
          <div className="flex justify-center">
            <div className="w-16 h-16 rounded-2xl bg-slate-950 border border-slate-800 p-2 flex items-center justify-center overflow-hidden shadow-lg">
              <img
                src={eventData.organization.logo_url}
                alt={eventData.organization.name || 'Organization Logo'}
                className="w-full h-full object-contain"
              />
            </div>
          </div>
        ) : eventData?.organization?.name ? (
          <div className="flex justify-center">
            <div className="w-16 h-16 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 font-extrabold text-xl shadow-lg">
              {eventData.organization.name.slice(0, 2).toUpperCase()}
            </div>
          </div>
        ) : null}

        <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-semibold">
          <Radio className="w-3.5 h-3.5" />
          <span>{eventData?.organization?.name ? `${eventData.organization.name.toUpperCase()} • VOCNIX LIVE` : 'VOCNIX LIVE BROADCAST'}</span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
          {eventData?.title || 'Live Translation Session'}
        </h1>
        {eventData?.description && (
          <p className="text-sm text-slate-400 max-w-md mx-auto">{eventData.description}</p>
        )}
      </div>

      {/* Notification error banner */}
      {error && (
        <div className="p-4 rounded-2xl bg-red-500/15 border border-red-500/30 flex items-start space-x-3 text-red-200 text-xs">
          <AlertCircle className="w-4 h-4 text-red-400 flex-shrink-0 mt-0.5" />
          <div>
            <strong className="font-semibold text-red-100">Notice: </strong>
            <span>{error}</span>
          </div>
        </div>
      )}

      {/* =========================================================================
          PHASE 1: LANGUAGE SELECTION FIRST (Mandatory Before Entering Session)
         ========================================================================= */}
      {!isLanguageLocked ? (
        <div className="bg-slate-900/90 border border-slate-800 rounded-3xl p-6 sm:p-8 space-y-6 shadow-2xl relative overflow-hidden">
          <div className="space-y-2 border-b border-slate-800 pb-5 text-center sm:text-left">
            <div className="inline-flex items-center space-x-1.5 text-xs font-bold uppercase tracking-wider text-emerald-400 bg-emerald-500/10 px-2.5 py-1 rounded-lg border border-emerald-500/20">
              <Globe className="w-3.5 h-3.5" />
              <span>Step 1 • Select Language</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
              Select Your Preferred Language
            </h2>
            <p className="text-xs text-slate-400 leading-relaxed">
              Choose the language you wish to hear. Once you enter the session, your listening channel will be locked to this language.
            </p>
          </div>

          {/* Language Options Grid */}
          <div className="space-y-3">
            <label className="text-xs font-semibold text-slate-300 uppercase tracking-wider">
              Available Broadcast Channels ({availableLanguages.length})
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {availableLanguages.map((lang) => {
                const isSelected = pendingSelection?.id === lang.id;
                const isLive = lang.roomStatus === 'live';
                return (
                  <button
                    key={lang.id}
                    type="button"
                    onClick={() => setPendingSelection(lang)}
                    className={`w-full p-4 rounded-2xl border text-left transition relative flex items-center justify-between ${
                      isSelected
                        ? 'bg-emerald-500/15 border-emerald-500/60 shadow-lg shadow-emerald-500/10 ring-2 ring-emerald-500/20'
                        : 'bg-slate-950/60 border-slate-800 hover:border-slate-700 hover:bg-slate-950'
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex items-center space-x-2">
                        <span className="font-bold text-base text-white">{lang.languageName}</span>
                        <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 border border-slate-700">
                          {lang.languageCode}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400 flex items-center space-x-1.5">
                        <span
                          className={`w-2 h-2 rounded-full ${isLive ? 'bg-emerald-400' : 'bg-slate-600'}`}
                        />
                        <span>{isLive ? 'Live broadcasting' : 'Ready'}</span>
                      </div>
                    </div>

                    <div className="flex-shrink-0">
                      {isSelected ? (
                        <div className="w-6 h-6 rounded-full bg-emerald-500 text-slate-950 flex items-center justify-center shadow">
                          <CheckCircle2 className="w-4 h-4 text-white" />
                        </div>
                      ) : (
                        <div className="w-6 h-6 rounded-full border border-slate-700" />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Confirmation Action Button */}
          <div className="pt-2">
            <button
              onClick={handleConfirmLanguageSelection}
              disabled={!pendingSelection || connectingAudio}
              className="w-full py-4 rounded-2xl bg-emerald-500 hover:bg-emerald-600 active:scale-[0.99] text-white font-bold text-sm sm:text-base flex items-center justify-center space-x-2.5 transition shadow-xl shadow-emerald-500/25 disabled:opacity-50"
            >
              {connectingAudio ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span>Entering Session...</span>
                </>
              ) : (
                <>
                  <Headphones className="w-5 h-5" />
                  <span>Confirm & Listen in {pendingSelection?.languageName || 'Selected Language'}</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </div>
        </div>
      ) : (
        /* =========================================================================
            PHASE 2: STRICT SINGLE-LANGUAGE LISTENING CONSOLE
            - Zero other languages visible
            - Zero language dropdowns, tabs, or buttons
            - Locked permanently to the chosen language
           ========================================================================= */
        <div className="bg-slate-900/90 border border-slate-800 rounded-3xl p-6 sm:p-8 space-y-6 text-center shadow-2xl relative">
          {/* Strict Single-Language Lock Indicator */}
          <div className="inline-flex items-center space-x-2 px-4 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-bold tracking-wide">
            <Lock className="w-3.5 h-3.5 text-emerald-400" />
            <span>LISTENING IN {lockedLanguage?.languageName.toUpperCase()}</span>
          </div>

          {/* Connection status indicator & Listener count */}
          <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 text-xs">
            <div className="flex items-center space-x-1.5 text-slate-400">
              <span
                className={`w-2.5 h-2.5 rounded-full ${audioConnected ? 'bg-emerald-400' : 'bg-slate-600'}`}
              />
              <span className="capitalize">{audioState}</span>
            </div>
            <span>•</span>
            <div className="flex items-center space-x-1 text-slate-400">
              <Users className="w-3.5 h-3.5 text-blue-400" />
              <span>{listenerCount} Listening</span>
            </div>
            <span>•</span>
            <div className="flex items-center space-x-1 text-slate-400">
              <Radio className="w-3 h-3 text-emerald-400" />
              <span className="text-[11px] text-emerald-400 font-medium">
                {eventData?.useMono !== false ? 'Mono (Data Saver)' : 'Stereo Audio'}
              </span>
            </div>
            {isWakeLockSupported && audioConnected && (
              <>
                <span>•</span>
                <button
                  type="button"
                  onClick={() => setWakeLockEnabled((prev) => !prev)}
                  className={`flex items-center space-x-1 px-2 py-0.5 rounded-full border text-[11px] font-medium transition ${
                    wakeLockEnabled && isWakeLockActive
                      ? 'text-amber-300 bg-amber-500/10 border-amber-500/30'
                      : 'text-slate-400 bg-slate-950 border-slate-800 hover:text-slate-200'
                  }`}
                  title={
                    wakeLockEnabled
                      ? 'Screen stays awake. Tap to allow auto-lock and save battery (audio keeps playing).'
                      : 'Battery saver: screen can lock. Tap to keep screen awake.'
                  }
                >
                  <Sun className="w-3 h-3" />
                  <span>{wakeLockEnabled ? 'Screen Awake' : 'Battery Saver'}</span>
                </button>
              </>
            )}
          </div>

          {/* Static lightweight audio indicator (battery-friendly: no continuous GPU animations) */}
          <div className="h-12 flex items-center justify-center py-2">
            {audioConnected && hasRemoteTrack ? (
              <div className="inline-flex items-center space-x-2.5 px-4 py-2 rounded-full bg-emerald-500/10 border border-emerald-500/25">
                <div className="flex items-center space-x-1" aria-hidden="true">
                  <div className="w-1 h-3 bg-emerald-400 rounded-full" />
                  <div className="w-1 h-5 bg-emerald-400 rounded-full" />
                  <div className="w-1 h-4 bg-emerald-400 rounded-full" />
                  <div className="w-1 h-2.5 bg-emerald-400 rounded-full" />
                  <div className="w-1 h-5 bg-emerald-400 rounded-full" />
                </div>
                <span className="text-xs font-semibold text-emerald-300">Live Audio Receiving</span>
              </div>
            ) : (
              <div className="text-xs text-slate-500 italic">
                {audioConnected
                  ? 'Waiting for ' + (lockedLanguage?.languageName || '') + ' translator audio...'
                  : 'Audio stream idle'}
              </div>
            )}
          </div>

          {/* Primary Action Button (TAP TO LISTEN) */}
          {!audioConnected ? (
            <button
              onClick={() => {
                if (audioElementRef.current) {
                  audioElementRef.current.setAttribute('playsinline', '');
                  audioElementRef.current.setAttribute('webkit-playsinline', '');
                  audioElementRef.current.muted = false;
                  audioElementRef.current.play().catch(() => {});
                }
                if (lockedLanguage) connectToAudioRoom(lockedLanguage);
              }}
              disabled={connectingAudio || !lockedLanguage}
              className="w-full py-4 rounded-2xl bg-emerald-500 hover:bg-emerald-600 active:scale-[0.99] text-white font-bold text-base flex items-center justify-center space-x-3 transition shadow-xl shadow-emerald-500/25 disabled:opacity-50"
            >
              {connectingAudio ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span>CONNECTING LIVE AUDIO...</span>
                </>
              ) : (
                <>
                  <Headphones className="w-5 h-5" />
                  <span>TAP TO LISTEN IN {lockedLanguage?.languageName.toUpperCase()}</span>
                </>
              )}
            </button>
          ) : (
            <div className="space-y-4 pt-2">
              {/* Autoplay Unlock Banner (iOS Safari, WhatsApp In-App Browser & strict autoplay policies) */}
              {audioBlocked && !isMuted && (
                <button
                  type="button"
                  onClick={handleEnableAudioTap}
                  className="w-full py-3.5 px-4 rounded-2xl bg-amber-500 hover:bg-amber-400 active:scale-[0.99] text-slate-950 font-extrabold text-sm flex items-center justify-center space-x-2 transition shadow-lg"
                >
                  <Volume2 className="w-5 h-5" />
                  <span>Tap to Enable Sound</span>
                </button>
              )}

              <div className="bg-slate-950/70 border border-slate-800/80 p-4 rounded-2xl max-w-xs mx-auto space-y-3">
                <div className="flex items-center justify-center space-x-3">
                  <button
                    onClick={toggleMute}
                    className="p-2.5 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-200 transition shrink-0"
                    title={isMuted ? 'Unmute' : 'Mute'}
                  >
                    {isMuted ? <VolumeX className="w-5 h-5 text-red-400" /> : <Volume2 className="w-5 h-5" />}
                  </button>
                  {!isIosDevice ? (
                    <>
                      <input
                        type="range"
                        min="0"
                        max="3"
                        step="0.1"
                        value={isMuted ? 0 : volume}
                        onChange={(e) => handleVolumeChange(parseFloat(e.target.value))}
                        className={`w-36 cursor-pointer ${volume > 1 && !isMuted ? 'accent-amber-400' : 'accent-emerald-500'}`}
                        aria-label="Audio volume and boost"
                      />
                      <span
                        className={`text-xs font-mono font-bold w-11 text-right tabular-nums ${
                          isMuted ? 'text-red-400' : volume > 1 ? 'text-amber-300' : 'text-emerald-300'
                        }`}
                      >
                        {isMuted ? '0%' : `${Math.round(volume * 100)}%`}
                      </span>
                    </>
                  ) : (
                    <span className="text-xs font-medium text-slate-300">
                      {isMuted ? 'Audio Muted' : 'Audio On — use iPhone volume buttons'}
                    </span>
                  )}
                </div>

                {/* Quick Volume Boost Presets (Android & Desktop — bypassed on iOS WebKit for reliability) */}
                {!isIosDevice && (
                  <>
                    <div className="flex items-center justify-center gap-1.5">
                      {[
                        { label: '100%', val: 1 },
                        { label: '150%', val: 1.5 },
                        { label: '200%', val: 2 },
                        { label: '300%', val: 3 },
                      ].map((preset) => {
                        const active = !isMuted && Math.abs(volume - preset.val) < 0.05;
                        const isBoost = preset.val > 1;
                        return (
                          <button
                            key={preset.label}
                            type="button"
                            onClick={() => handleVolumeChange(preset.val)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${
                              active
                                ? isBoost
                                  ? 'bg-amber-500/25 border-amber-400/60 text-amber-200'
                                  : 'bg-emerald-500/25 border-emerald-400/60 text-emerald-200'
                                : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white hover:border-slate-700'
                            }`}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>
                    {!isMuted && volume > 1 && (
                      <p className="text-[10px] text-amber-300/90 font-medium text-center">
                        Audio Boost active ({Math.round(volume * 100)}%) with soft limiter
                      </p>
                    )}
                  </>
                )}
              </div>

              {liveTranscriptEnabled && (
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => setIsTranscriptOpen(true)}
                    className="inline-flex items-center justify-center space-x-2 px-4 py-2 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-700 hover:border-emerald-500/50 text-slate-200 hover:text-emerald-300 text-xs font-semibold transition active:scale-[0.99]"
                  >
                    <Subtitles className="w-4 h-4 text-emerald-400" />
                    <span>Show Live Transcript</span>
                  </button>
                </div>
              )}

              <p className="text-[11px] text-slate-500">
                Connected to dedicated {lockedLanguage?.languageName} live stream. Audio is synchronized in real time.
              </p>
            </div>
          )}

          {/* =========================================================================
              INTERACTIVITY: AUDIENCE ANNOUNCEMENT BOX & LIVE UPDATES
             ========================================================================= */}
          <div className="space-y-3 pt-2 text-left">
            {/* New incoming announcement banner toast */}
            {newAnnouncementAlert && (
              <div className="p-3.5 rounded-2xl bg-emerald-500/15 border-2 border-emerald-400/60 shadow-lg flex items-start space-x-3">
                <div className="p-1.5 rounded-xl bg-emerald-500 text-slate-950 flex-shrink-0 mt-0.5">
                  <Bell className="w-4 h-4 text-slate-950" />
                </div>
                <div className="space-y-0.5 flex-1 min-w-0">
                  <div className="flex items-center space-x-2">
                    <span className="text-[11px] font-black uppercase tracking-wider text-emerald-300">
                      New Announcement
                    </span>
                    <span className="text-[10px] text-emerald-400/80 font-mono">
                      • {newAnnouncementAlert.senderName || 'Translator'}
                    </span>
                  </div>
                  <p className="text-xs font-semibold text-white leading-relaxed break-words">
                    {newAnnouncementAlert.message}
                  </p>
                </div>
              </div>
            )}

            <div className="bg-slate-950/80 border border-slate-800 rounded-2xl overflow-hidden shadow-inner">
              {/* Header */}
              <button
                type="button"
                onClick={() => setIsAnnouncementExpanded(!isAnnouncementExpanded)}
                className="w-full p-4 flex items-center justify-between hover:bg-slate-900/60 transition text-left"
              >
                <div className="flex items-center space-x-2.5">
                  <div className="p-1.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400">
                    <Megaphone className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="flex items-center space-x-2">
                      <span className="text-xs sm:text-sm font-bold text-white">Announcements</span>
                      {announcements.length > 0 && (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 text-[10px] font-bold border border-emerald-500/30">
                          {announcements.length}
                        </span>
                      )}
                    </div>
                    <p className="text-[10px] text-slate-400">Messages & updates from the translator</p>
                  </div>
                </div>

                <div className="flex items-center space-x-2 text-slate-400">
                  <span className="text-[10px] hidden sm:inline text-slate-500">
                    {isAnnouncementExpanded ? 'Collapse' : 'Expand'}
                  </span>
                  {isAnnouncementExpanded ? (
                    <ChevronUp className="w-4 h-4 text-slate-400" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-slate-400" />
                  )}
                </div>
              </button>

              {/* Collapsible Content */}
              {isAnnouncementExpanded && (
                <div className="px-4 pb-4 border-t border-slate-900 space-y-2.5 pt-3">
                  {announcements.length === 0 ? (
                    <div className="p-4 rounded-xl bg-slate-900/40 border border-slate-800/60 text-center space-y-1">
                      <MessageSquare className="w-5 h-5 text-slate-600 mx-auto" />
                      <p className="text-xs text-slate-400 font-medium">No announcements yet</p>
                      <p className="text-[11px] text-slate-500">
                        When the translator broadcasts messages or instructions, they will appear here live.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                      {announcements
                        .slice()
                        .reverse()
                        .map((ann, idx) => {
                          const timeStr = ann.createdAt
                            ? new Date(ann.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                            : '';
                          return (
                            <div
                              key={ann.id || idx}
                              className="p-3 rounded-xl bg-slate-900/90 border border-slate-800 space-y-1 shadow-sm"
                            >
                              <div className="flex items-center justify-between text-[11px]">
                                <div className="flex items-center space-x-1.5">
                                  <span className="font-bold text-emerald-400">
                                    {ann.senderName || 'Translator'}
                                  </span>
                                  {ann.languageCode && (
                                    <span className="text-[9px] uppercase font-mono px-1 py-0.2 rounded bg-slate-800 text-slate-400 border border-slate-700">
                                      {ann.languageCode}
                                    </span>
                                  )}
                                </div>
                                <span className="text-[10px] text-slate-500 font-mono">{timeStr}</span>
                              </div>
                              <p className="text-xs text-slate-200 leading-relaxed break-words">{ann.message}</p>
                            </div>
                          );
                        })}
                    </div>
                  )}

                  <div className="flex items-center justify-between text-[10px] text-slate-500 pt-1 border-t border-slate-900/80">
                    <span className="flex items-center space-x-1 text-emerald-400">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                      <span>Live Data Sync</span>
                    </span>
                    <span>Synchronized across audience</span>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Exit / Leave Channel Action Button */}
          <div className="pt-2 border-t border-slate-800/80">
            <button
              onClick={handleExitSession}
              disabled={isExiting}
              className="w-full py-3.5 px-4 rounded-2xl bg-slate-950 hover:bg-red-500/10 border border-slate-800 hover:border-red-500/40 text-slate-400 hover:text-red-300 font-semibold text-xs sm:text-sm flex items-center justify-center space-x-2 transition shadow-sm active:scale-[0.99] disabled:opacity-50"
            >
              {isExiting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-red-400" />
                  <span>Exiting...</span>
                </>
              ) : (
                <>
                  <LogOut className="w-4 h-4 text-red-400" />
                  <span>Exit</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}
      {/* Lazy-loaded Offline Live Transcript Modal (TinyASR WASM — gated by env flag & 0 overhead until clicked) */}
      {liveTranscriptEnabled && isTranscriptOpen && lockedLanguage && (
        <LiveTranscriptModal
          open={isTranscriptOpen}
          onClose={() => setIsTranscriptOpen(false)}
          languageCode={lockedLanguage.languageCode}
          languageName={lockedLanguage.languageName}
          getRemoteAudioTrack={() => audioServiceRef.current?.getRemoteAudioMediaStreamTrack() || null}
          trackVersion={remoteTrackVersion}
        />
      )}
    </div>
    </>
  );
}
