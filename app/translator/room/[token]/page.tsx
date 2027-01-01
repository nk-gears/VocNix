'use client';

import { useEffect, useState, useRef } from 'react';
import { useParams } from 'next/navigation';
import {
  Mic,
  MicOff,
  Radio,
  Play,
  Pause,
  Square,
  Users,
  Clock,
  Volume2,
  AlertCircle,
  CheckCircle,
  Globe,
  Settings,
  Download,
  Disc,
  RotateCcw,
  Share2,
  Copy,
  Check,
  QrCode,
  X,
  ExternalLink,
  Megaphone,
  Send,
  MessageSquare,
  Lock,
  Eye,
  EyeOff,
  Loader2,
  ChevronDown,
  ChevronUp,
  Sliders,
  Sun,
} from 'lucide-react';
import QRCode from 'qrcode';
import { DisconnectReason } from 'livekit-client';
import { AudioService, AudioConnectionStatus, AnnouncementData, MonoInputChannel } from '@/lib/audio/AudioService';
import { useWakeLock, useMediaSession } from '@/lib/audio/useWakeLock';
import {
  Mp3Recorder,
  RecordingState,
  Mp3RecordingResult,
  RecoverableRecording,
} from '@/lib/audio/mp3Recorder';

export default function TranslatorRoomPage() {
  const params = useParams();
  const token = params?.token as string;

  // Connection & Room state
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [roomData, setRoomData] = useState<{
    id: string;
    livekitRoomName: string;
    languageName: string;
    languageCode: string;
    eventTitle: string;
    eventId?: string;
    eventPublicToken?: string;
    startedAt?: string;
    useMono?: boolean;
    organization?: { id: string; name: string; logo_url?: string } | null;
  } | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [livekitToken, setLivekitToken] = useState<string | null>(null);
  const [wsUrl, setWsUrl] = useState<string | null>(null);

  // Anonymous Translator Access Password Gate
  const [requiresPassword, setRequiresPassword] = useState(false);
  const [roomPreview, setRoomPreview] = useState<{
    eventTitle: string;
    languageName: string;
    languageCode: string;
    livekitRoomName: string;
    useMono?: boolean;
    organization?: { id: string; name: string; logo_url?: string } | null;
  } | null>(null);
  const [accessPassword, setAccessPassword] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [verifyingPassword, setVerifyingPassword] = useState(false);
  const [showAccessPassword, setShowAccessPassword] = useState(false);

  // Audience Link Share State
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [qrCodeDataUrl, setQrCodeDataUrl] = useState<string | null>(null);

  // Audio & Broadcast state
  const [broadcastState, setBroadcastState] = useState<'idle' | 'live' | 'paused' | 'stopped'>('idle');
  const [isRestartingBroadcast, setIsRestartingBroadcast] = useState(false);
  const [takeoverNotice, setTakeoverNotice] = useState<string | null>(null);
  const [connectionStatus, setConnectionStatus] = useState<AudioConnectionStatus>('idle');
  const [audioLevel, setAudioLevel] = useState<number>(0);
  const [listenerCount, setListenerCount] = useState<number>(0);
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);

  // Devices
  const [audioDevices, setAudioDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('');

  // Advanced Audio Settings (USB Audio Interface L/R Fallback — collapsed by default)
  const [showAdvancedAudio, setShowAdvancedAudio] = useState(false);
  const [useUsbFallback, setUseUsbFallback] = useState(false);
  const [monoInputChannel, setMonoInputChannel] = useState<MonoInputChannel>('left');
  const [channelLevels, setChannelLevels] = useState<[number, number]>([0, 0]);
  const [detectedInputChannels, setDetectedInputChannels] = useState<number>(1);
  const [switchingAudioMode, setSwitchingAudioMode] = useState(false);
  const [showNoSignalHint, setShowNoSignalHint] = useState(false);
  const noSignalSinceRef = useRef<number | null>(null);
  const audioLevelRef = useRef<number>(0);

  // Audio Recording (MP3) state
  const [recordingState, setRecordingState] = useState<RecordingState>('idle');
  const [recordingSeconds, setRecordingSeconds] = useState<number>(0);
  const [recordingResult, setRecordingResult] = useState<Mp3RecordingResult | null>(null);
  const [recordingError, setRecordingError] = useState<string | null>(null);
  const [recoverableRecordings, setRecoverableRecordings] = useState<RecoverableRecording[]>([]);
  const [recoveringId, setRecoveringId] = useState<string | null>(null);

  // Announcements & Audience Interactivity state
  const [announcements, setAnnouncements] = useState<AnnouncementData[]>([]);
  const [announcementText, setAnnouncementText] = useState<string>('');
  const [isSendingAnnouncement, setIsSendingAnnouncement] = useState<boolean>(false);
  const [isClearingAnnouncements, setIsClearingAnnouncements] = useState<boolean>(false);
  const [announcementSuccessMsg, setAnnouncementSuccessMsg] = useState<string | null>(null);

  const audioServiceRef = useRef<AudioService | null>(null);
  const mp3RecorderRef = useRef<Mp3Recorder | null>(null);
  const timerIntervalRef = useRef<NodeJS.Timeout | null>(null);

  // Keep mobile/tablet screen awake while translator session is active (live or paused)
  const isTranslatorActive = broadcastState === 'live' || broadcastState === 'paused';
  const { isActive: isWakeLockActive } = useWakeLock(isTranslatorActive);
  useMediaSession({
    enabled: isTranslatorActive,
    title: roomData?.eventTitle ? `Broadcasting: ${roomData.eventTitle}` : 'VocNix Translator Broadcast',
    artist: roomData?.languageName ? `${roomData.languageName} Translator` : 'Translator Booth',
    album: roomData?.organization?.name || 'VocNix',
    playbackState: broadcastState === 'live' ? 'playing' : 'paused',
  });

  // Initialize AudioService and discover audio inputs
  useEffect(() => {
    const service = new AudioService({
      onConnectionChange: (status) => setConnectionStatus(status),
      onParticipantCountChange: (count) => {
        if (count > 0) {
          setListenerCount((prev) => Math.max(prev, count));
        }
      },
      onAudioLevelChange: (level) => {
        audioLevelRef.current = level;
        setAudioLevel(level);
      },
      onChannelLevelsChange: (levels) => setChannelLevels(levels),
      onInputChannelsDetected: (channels) => setDetectedInputChannels(channels),
      onDisconnected: (reason) => {
        if (reason === DisconnectReason.DUPLICATE_IDENTITY) {
          // Another translator took over this shared session.
          // CRITICAL: Do NOT call PATCH /api/sessions/{id} stop — clear local sessionId
          // so the new translator's active broadcast continues uninterrupted.
          setSessionId(null);
          setBroadcastState('stopped');
          setTakeoverNotice(
            'Another translator took over this language channel. Your broadcast has been stopped.'
          );
          setError(null);
        }
      },
      onError: (err) => setError(err.message),
    });
    audioServiceRef.current = service;

    // Restore preferred L/R channel for USB fallback (keep fallback OFF by default)
    try {
      const savedCh = localStorage.getItem('vocnix_mono_channel');
      if (savedCh === 'left' || savedCh === 'right') {
        setMonoInputChannel(savedCh);
      }
    } catch {}

    async function loadDevices() {
      try {
        if (navigator.mediaDevices && navigator.mediaDevices.enumerateDevices) {
          const devices = await navigator.mediaDevices.enumerateDevices();
          const audioInputs = devices.filter((d) => d.kind === 'audioinput');
          setAudioDevices(audioInputs);
          if (audioInputs.length > 0 && !selectedDeviceId) {
            setSelectedDeviceId(audioInputs[0].deviceId);
          }
        }
      } catch {}
    }
    loadDevices();

    return () => {
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
      service.disconnect();
      mp3RecorderRef.current?.destroy();
    };
  }, []);

  // Verify translator room token (with optional event-specific password for anonymous access)
  const authenticateTranslatorRoom = async (passwordAttempt?: string, isManualSubmit = false) => {
    if (!token) return;
    try {
      if (isManualSubmit) {
        setVerifyingPassword(true);
        setPasswordError(null);
      } else {
        setLoading(true);
        setError(null);
      }

      const payload: Record<string, any> = {
        secureRoomToken: token,
        translatorName: 'Translator',
      };
      if (passwordAttempt && passwordAttempt.trim()) {
        payload.translatorPassword = passwordAttempt.trim();
      }

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 15000);
      let res: Response;
      try {
        res = await fetch('/api/livekit/translator-token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timeoutId);
      }

      const data = await res.json();
      if (!res.ok || !data.success) {
        if (data.requiresPassword) {
          setRequiresPassword(true);
          if (data.roomPreview) {
            setRoomPreview(data.roomPreview);
          }
          if (typeof window !== 'undefined' && passwordAttempt) {
            sessionStorage.removeItem(`vocnix_trn_pass_${token}`);
          }
          if (isManualSubmit || data.invalidPassword) {
            setPasswordError(data.error || 'Incorrect translator password.');
          }
          setLoading(false);
          setVerifyingPassword(false);
          return;
        }
        setError(data.error || 'Failed to authenticate translator session');
        setLoading(false);
        setVerifyingPassword(false);
        return;
      }

      if (typeof window !== 'undefined' && passwordAttempt && passwordAttempt.trim()) {
        sessionStorage.setItem(`vocnix_trn_pass_${token}`, passwordAttempt.trim());
      }

      setRequiresPassword(false);
      setPasswordError(null);
      setRoomData(data.room);
      setSessionId(data.sessionId);
      setLivekitToken(data.token);
      setWsUrl(data.wsUrl);

      if (data.room?.startedAt) {
        const startedMs = new Date(data.room.startedAt).getTime();
        const elapsed = Math.max(0, Math.floor((Date.now() - startedMs) / 1000));
        if (elapsed < 12 * 3600) {
          setElapsedSeconds(elapsed);
        }
      }

      setLoading(false);
      setVerifyingPassword(false);
    } catch (err: any) {
      if (isManualSubmit) {
        setPasswordError(err.message || 'Network error verifying password');
        setVerifyingPassword(false);
      } else {
        setError(err.message || 'Network error authenticating room');
        setLoading(false);
      }
    }
  };

  // Fetch verified room information from backend
  useEffect(() => {
    const savedPass =
      typeof window !== 'undefined' && token
        ? sessionStorage.getItem(`vocnix_trn_pass_${token}`) || undefined
        : undefined;
    authenticateTranslatorRoom(savedPass, false);
  }, [token]);

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessPassword.trim()) {
      setPasswordError('Please enter the event translator password.');
      return;
    }
    await authenticateTranslatorRoom(accessPassword.trim(), true);
  };

  // Authoritative elapsed time counter
  useEffect(() => {
    if (broadcastState === 'live') {
      timerIntervalRef.current = setInterval(() => {
        setElapsedSeconds((prev) => prev + 1);
      }, 1000);
    } else {
      if (timerIntervalRef.current) {
        clearInterval(timerIntervalRef.current);
      }
    }
    return () => {
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
    };
  }, [broadcastState]);

  // Periodic real-time listener count sync (every 1.5 seconds)
  useEffect(() => {
    if (!roomData?.id) return;
    let isMounted = true;
    const fetchStats = async () => {
      try {
        const res = await fetch(`/api/rooms/${roomData.id}/stats?t=${Date.now()}`, { cache: 'no-store' });
        const data = await res.json();
        if (isMounted && data.success && typeof data.listenerCount === 'number') {
          setListenerCount(data.listenerCount);
        }
      } catch {}
    };
    fetchStats();
    const interval = setInterval(fetchStats, 4000);
    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, [roomData?.id]);

  // Periodic session heartbeat while live and actively connected to LiveKit audio stream
  useEffect(() => {
    if (!sessionId || broadcastState !== 'live' || connectionStatus !== 'connected') return;
    const sendHeartbeat = () => {
      fetch(`/api/sessions/${sessionId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'resume' }),
      }).catch(() => {});
    };
    sendHeartbeat();
    const interval = setInterval(sendHeartbeat, 15000);
    return () => clearInterval(interval);
  }, [sessionId, broadcastState, connectionStatus]);

  // Handle browser tab close / pagehide cleanup
  useEffect(() => {
    const handleLeave = () => {
      if (sessionId) {
        const payload = JSON.stringify({ action: 'stop' });
        if (typeof navigator !== 'undefined' && navigator.sendBeacon) {
          navigator.sendBeacon(`/api/sessions/${sessionId}`, new Blob([payload], { type: 'application/json' }));
        }
      }
    };
    window.addEventListener('beforeunload', handleLeave);
    window.addEventListener('pagehide', handleLeave);
    return () => {
      window.removeEventListener('beforeunload', handleLeave);
      window.removeEventListener('pagehide', handleLeave);
    };
  }, [sessionId]);

  // Load announcements for this room with lightweight periodic sync (15s)
  useEffect(() => {
    if (!roomData?.id) return;
    const targetRoomId = roomData.id;
    let isMounted = true;

    const fetchAnnouncements = async () => {
      try {
        const res = await fetch(`/api/rooms/${targetRoomId}/announcements`, { cache: 'no-store' });
        if (!res.ok) return;
        const data = await res.json();
        if (isMounted && data.success && Array.isArray(data.announcements)) {
          const incoming: AnnouncementData[] = data.announcements.map((a: any) => ({
            id: a.id,
            roomId: a.room_id || a.roomId,
            senderName: a.sender_name || a.senderName || 'Translator',
            languageCode: a.language_code || a.languageCode,
            message: a.message,
            createdAt: a.created_at || a.createdAt,
          }));
          setAnnouncements((prev) => {
            if (prev.length !== incoming.length) {
              return incoming;
            }
            const prevLastId = prev[prev.length - 1]?.id;
            const incLastId = incoming[incoming.length - 1]?.id;
            if (prevLastId !== incLastId) {
              return incoming;
            }
            return prev;
          });
        }
      } catch {}
    };

    fetchAnnouncements();
    const syncInterval = setInterval(fetchAnnouncements, 15000);

    return () => {
      isMounted = false;
      clearInterval(syncInterval);
    };
  }, [roomData?.id]);

  const handleSendAnnouncement = async (textToSend?: string) => {
    const content = (textToSend || announcementText || '').trim();
    if (!content) return;
    if (!roomData?.id) {
      setError('Room not ready yet to send announcement.');
      return;
    }

    setIsSendingAnnouncement(true);
    setAnnouncementSuccessMsg(null);
    try {
      const senderName = `Translator (${roomData.languageName || 'Live'})`;
      const clientMessageId = `ann_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      let livekitAnn: AnnouncementData | null = null;

      // 1. Instant zero-latency broadcast via WebRTC DataChannel if live or paused
      if (audioServiceRef.current && (broadcastState === 'live' || broadcastState === 'paused')) {
        try {
          livekitAnn = await audioServiceRef.current.sendAnnouncement(content, {
            id: clientMessageId,
            senderName,
            languageCode: roomData.languageCode,
            roomId: roomData.id,
          });
        } catch (dcErr) {
          console.warn('[Translator] WebRTC data channel warning:', dcErr);
        }
      }

      // 2. Persist to REST database endpoint with the same ID for deduplication & late joiners
      const res = await fetch(`/api/rooms/${roomData.id}/announcements`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: clientMessageId,
          message: content,
          senderName,
          languageCode: roomData.languageCode,
        }),
      });

      const resData = await res.json();
      if (!res.ok || !resData.success) {
        throw new Error(resData.error || 'Failed to persist announcement');
      }

      const finalItem: AnnouncementData = livekitAnn || {
        id: resData.announcement?.id || clientMessageId,
        roomId: roomData.id,
        senderName,
        languageCode: roomData.languageCode,
        message: content,
        createdAt: resData.announcement?.created_at || new Date().toISOString(),
      };

      setAnnouncements((prev) => {
        const finalTime = new Date(finalItem.createdAt).getTime();
        const isDup = prev.some(
          (p) =>
            p.id === finalItem.id ||
            (p.message === finalItem.message &&
              Math.abs(new Date(p.createdAt).getTime() - finalTime) < 10000)
        );
        if (isDup) return prev;
        return [...prev, finalItem];
      });
      setAnnouncementText('');
      setAnnouncementSuccessMsg('Announcement broadcasted to audience!');
      setTimeout(() => setAnnouncementSuccessMsg(null), 3000);
    } catch (err: any) {
      setError(err.message || 'Failed to send announcement');
    } finally {
      setIsSendingAnnouncement(false);
    }
  };

  const handleClearAnnouncementText = () => {
    setAnnouncementText('');
    setAnnouncementSuccessMsg(null);
  };

  const handleResetAnnouncements = async () => {
    if (!roomData?.id || announcements.length === 0) return;
    if (!window.confirm('Reset and clear all broadcasted announcements for this room? This will also clear them from audience screens.')) {
      return;
    }

    setIsClearingAnnouncements(true);
    setAnnouncementSuccessMsg(null);
    try {
      const savedPass =
        typeof window !== 'undefined' && token
          ? sessionStorage.getItem(`vocnix_trn_pass_${token}`) || undefined
          : undefined;

      // 1. Delete persisted announcements for this room on the backend
      const res = await fetch(`/api/rooms/${roomData.id}/announcements`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          secureRoomToken: token,
          ...(savedPass ? { translatorPassword: savedPass } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to reset announcements');
      }

      // 2. Immediately notify live audience members via WebRTC DataChannel if connected
      if (audioServiceRef.current && (broadcastState === 'live' || broadcastState === 'paused')) {
        try {
          await audioServiceRef.current.clearAnnouncements(roomData.id);
        } catch (dcErr) {
          console.warn('[Translator] WebRTC clear announcement signal warning:', dcErr);
        }
      }

      setAnnouncements([]);
      setAnnouncementText('');
      setAnnouncementSuccessMsg('Announcements reset.');
      setTimeout(() => setAnnouncementSuccessMsg(null), 3000);
    } catch (err: any) {
      setError(err.message || 'Failed to reset announcements');
    } finally {
      setIsClearingAnnouncements(false);
    }
  };

  // ==========================================================
  // TRANSLATOR CONTROLS
  // ==========================================================
  // Detect sustained zero/near-zero signal during standard Mono broadcast to surface USB L/R fallback hint
  useEffect(() => {
    const isStandardMonoLive =
      broadcastState === 'live' &&
      connectionStatus === 'connected' &&
      roomData?.useMono !== false &&
      !useUsbFallback;

    if (!isStandardMonoLive) {
      noSignalSinceRef.current = null;
      setShowNoSignalHint(false);
      return;
    }

    const checker = setInterval(() => {
      if (audioLevelRef.current > 0.015) {
        noSignalSinceRef.current = null;
        setShowNoSignalHint(false);
        return;
      }
      if (noSignalSinceRef.current === null) {
        noSignalSinceRef.current = Date.now();
      } else if (Date.now() - noSignalSinceRef.current >= 4000) {
        setShowNoSignalHint(true);
      }
    }, 500);

    return () => clearInterval(checker);
  }, [broadcastState, connectionStatus, roomData?.useMono, useUsbFallback]);

  const handleToggleUsbFallback = async (enabled: boolean) => {
    setUseUsbFallback(enabled);
    setShowNoSignalHint(false);
    if (!enabled) {
      setChannelLevels([0, 0]);
    }
    if (!audioServiceRef.current) return;
    if (broadcastState === 'live' || broadcastState === 'paused') {
      setSwitchingAudioMode(true);
      setError(null);
      try {
        await audioServiceRef.current.switchTranslatorCaptureMode({
          useUsbInterfaceFallback: enabled,
          monoChannel: monoInputChannel,
          audioDeviceId: selectedDeviceId || undefined,
          useMono: roomData?.useMono !== false,
        });
      } catch (err: any) {
        setUseUsbFallback(!enabled);
        setError(err.message || 'Failed to switch audio capture mode');
      } finally {
        setSwitchingAudioMode(false);
      }
    }
  };

  const handleSelectMonoChannel = (channel: MonoInputChannel) => {
    setMonoInputChannel(channel);
    try {
      localStorage.setItem('vocnix_mono_channel', channel);
    } catch {}
    if (audioServiceRef.current && useUsbFallback) {
      audioServiceRef.current.setMonoChannel(channel);
    }
  };

  const handleStartBroadcast = async () => {
    if (!wsUrl || !livekitToken || !audioServiceRef.current) {
      setError('Audio connection parameters not ready.');
      return;
    }

    try {
      setError(null);
      setTakeoverNotice(null);
      let resolvedWsUrl = wsUrl;
      if (typeof window !== 'undefined' && window.location.hostname === 'localhost' && wsUrl.includes('127.0.0.1')) {
        resolvedWsUrl = wsUrl.replace('127.0.0.1', 'localhost');
      }
      if (!resolvedWsUrl || resolvedWsUrl.includes('•') || (!resolvedWsUrl.startsWith('ws://') && !resolvedWsUrl.startsWith('wss://'))) {
        throw new Error(
          `Invalid audio connection URL: "${resolvedWsUrl}". Please verify the WebSocket connection URL in your environment settings.`
        );
      }
      await audioServiceRef.current.connectTranslator({
        wsUrl: resolvedWsUrl,
        token: livekitToken,
        audioDeviceId: selectedDeviceId || undefined,
        useMono: roomData?.useMono !== false,
        useUsbInterfaceFallback: useUsbFallback,
        monoChannel: monoInputChannel,
      });
      setBroadcastState('live');
      if (sessionId) {
        fetch(`/api/sessions/${sessionId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'resume' }),
        }).catch(() => {});
      }
    } catch (err: any) {
      setError(err.message || 'Failed to access microphone or connect to audio server');
    }
  };

  const handlePauseBroadcast = async () => {
    if (!audioServiceRef.current || !sessionId) return;
    try {
      await audioServiceRef.current.muteMicrophone();
      await fetch(`/api/sessions/${sessionId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'pause' }),
      });
      setBroadcastState('paused');
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleResumeBroadcast = async () => {
    if (!audioServiceRef.current || !sessionId) return;
    try {
      await audioServiceRef.current.unmuteMicrophone();
      await fetch(`/api/sessions/${sessionId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'resume' }),
      });
      setBroadcastState('live');
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleStopBroadcast = async () => {
    if (!audioServiceRef.current || !sessionId) return;
    const confirmStop = window.confirm('Are you sure you want to stop this live translation broadcast?');
    if (!confirmStop) return;

    try {
      audioServiceRef.current.disconnect();
      const res = await fetch(`/api/sessions/${sessionId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'stop' }),
      });
      const data = await res.json();
      setSessionId(null);
      setBroadcastState('stopped');
      alert(`Broadcast stopped. Total duration: ${data.usageMinutes || 0} minutes.`);
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleRestartBroadcast = async () => {
    if (!token || !audioServiceRef.current || isRestartingBroadcast) return;
    setIsRestartingBroadcast(true);
    setError(null);
    setTakeoverNotice(null);
    try {
      const savedPass =
        typeof window !== 'undefined'
          ? sessionStorage.getItem(`vocnix_trn_pass_${token}`) || undefined
          : undefined;
      const payload: Record<string, any> = {
        secureRoomToken: token,
        translatorName: 'Translator',
      };
      if (savedPass) payload.translatorPassword = savedPass;

      const res = await fetch('/api/livekit/translator-token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        if (data.requiresPassword) {
          setRequiresPassword(true);
          setRoomData(null);
          if (data.roomPreview) setRoomPreview(data.roomPreview);
          return;
        }
        throw new Error(data.error || 'Failed to start a new broadcast session.');
      }

      const freshWsUrl: string = data.wsUrl;
      const freshToken: string = data.token;
      const freshUseMono = data.room?.useMono !== false;

      let resolvedWsUrl = freshWsUrl;
      if (typeof window !== 'undefined' && window.location.hostname === 'localhost' && freshWsUrl.includes('127.0.0.1')) {
        resolvedWsUrl = freshWsUrl.replace('127.0.0.1', 'localhost');
      }

      setRoomData(data.room);
      setSessionId(data.sessionId);
      setLivekitToken(freshToken);
      setWsUrl(resolvedWsUrl);
      setElapsedSeconds(0);

      await audioServiceRef.current.connectTranslator({
        wsUrl: resolvedWsUrl,
        token: freshToken,
        audioDeviceId: selectedDeviceId || undefined,
        useMono: freshUseMono,
        useUsbInterfaceFallback: useUsbFallback,
        monoChannel: monoInputChannel,
      });
      setBroadcastState('live');
    } catch (err: any) {
      setError(err.message || 'Failed to restart broadcast.');
    } finally {
      setIsRestartingBroadcast(false);
    }
  };

  const formatTimer = (totalSeconds: number) => {
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  // ==========================================================
  // MP3 AUDIO RECORDING CONTROLS (Streaming + Crash Recovery)
  // ==========================================================
  useEffect(() => {
    if (!roomData?.id) return;
    Mp3Recorder.listRecoverableSessions(roomData.id)
      .then((list) => setRecoverableRecordings(list))
      .catch(() => {});
  }, [roomData?.id]);

  useEffect(() => {
    if (recordingState !== 'recording' && recordingState !== 'paused') return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [recordingState]);

  const handleStartRecording = async () => {
    try {
      setRecordingError(null);
      if (!mp3RecorderRef.current) {
        mp3RecorderRef.current = new Mp3Recorder({
          onStateChange: (st) => setRecordingState(st),
          onTick: (sec) => setRecordingSeconds(sec),
          onError: (err) => setRecordingError(err.message),
        });
      }
      await mp3RecorderRef.current.start(selectedDeviceId || undefined, {
        roomId: roomData?.id,
        languageName: roomData?.languageName,
        eventTitle: roomData?.eventTitle,
        bitrateKbps: 64,
      });
    } catch (err: any) {
      setRecordingError(err.message || 'Microphone access denied or not available');
    }
  };

  const handleRecoverRecording = async (rec: RecoverableRecording) => {
    setRecoveringId(rec.id);
    setRecordingError(null);
    try {
      const recovered = await Mp3Recorder.recoverSession(rec.id);
      const cleanLang = (rec.languageName || roomData?.languageName || 'Speech').replace(/[^a-zA-Z0-9]/g, '_');
      const stamp = new Date(rec.createdAt).toISOString().replace(/[:.]/g, '-');
      Mp3Recorder.downloadMp3(recovered.url, `VocNix_${cleanLang}_recovered_${stamp}.mp3`);
      setTimeout(() => URL.revokeObjectURL(recovered.url), 10000);
    } catch (err: any) {
      setRecordingError(err?.message || 'Failed to recover saved recording');
    } finally {
      setRecoveringId(null);
    }
  };

  const handleDiscardRecovered = async (sessionId: string) => {
    await Mp3Recorder.discardSession(sessionId);
    setRecoverableRecordings((prev) => prev.filter((r) => r.id !== sessionId));
  };

  const handlePauseRecording = () => {
    mp3RecorderRef.current?.pause();
  };

  const handleResumeRecording = () => {
    mp3RecorderRef.current?.resume();
  };

  const handleStopRecording = async () => {
    if (!mp3RecorderRef.current) return;
    try {
      setRecordingError(null);
      const res = await mp3RecorderRef.current.stop();
      setRecordingResult(res);
    } catch (err: any) {
      setRecordingError(err.message || 'Failed to encode MP3 audio');
    }
  };

  const handleDownloadRecording = () => {
    if (!recordingResult) return;
    const cleanLang = (roomData?.languageName || 'Speech').replace(/[^a-zA-Z0-9]/g, '_');
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const filename = `VocNix_${cleanLang}_${timestamp}.mp3`;
    Mp3Recorder.downloadMp3(recordingResult.url, filename);
  };

  const handleResetRecording = () => {
    const oldId = recordingResult?.sessionId;
    mp3RecorderRef.current?.destroy(true);
    if (oldId) {
      Mp3Recorder.discardSession(oldId).catch(() => {});
      setRecoverableRecordings((prev) => prev.filter((r) => r.id !== oldId));
    }
    setRecordingResult(null);
    setRecordingSeconds(0);
    setRecordingState('idle');
    setRecordingError(null);
  };

  const formatRecordTimer = (totalSeconds: number) => {
    const hrs = Math.floor(totalSeconds / 3600);
    const mins = Math.floor((totalSeconds % 3600) / 60);
    const secs = totalSeconds % 60;
    if (hrs > 0) {
      return `${hrs.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    }
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  // Audience Link Share logic
  const audienceUrl = typeof window !== 'undefined' && roomData?.eventPublicToken
    ? `${window.location.origin}/listen/${roomData.eventPublicToken}?lang=${encodeURIComponent(roomData.languageCode)}`
    : '';

  useEffect(() => {
    if (audienceUrl) {
      QRCode.toDataURL(audienceUrl, {
        width: 240,
        margin: 2,
        color: { dark: '#0f172a', light: '#ffffff' },
      })
        .then((url) => setQrCodeDataUrl(url))
        .catch(() => {});
    }
  }, [isShareModalOpen, audienceUrl]);

  const handleDownloadQrCode = () => {
    if (!qrCodeDataUrl) return;
    const a = document.createElement('a');
    a.href = qrCodeDataUrl;
    const lang = roomData?.languageName || 'channel';
    const ev = (roomData?.eventTitle || 'event').replace(/\s+/g, '_');
    a.download = `${ev}_${lang}_QRCode.png`;
    a.click();
  };

  const handleCopyLink = async () => {
    if (!audienceUrl) return;
    try {
      await navigator.clipboard.writeText(audienceUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      // Fallback
    }
  };

  const handleNativeShare = async () => {
    if (typeof navigator !== 'undefined' && navigator.share && audienceUrl) {
      try {
        await navigator.share({
          title: roomData?.eventTitle || 'VocNix Live Event',
          text: `Join the live translation audio session for ${roomData?.eventTitle || 'VocNix Live Event'}!`,
          url: audienceUrl,
        });
      } catch {}
    }
  };

  if (loading) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center space-y-4">
        <div className="w-12 h-12 rounded-full border-4 border-emerald-500 border-t-transparent animate-spin" />
        <p className="text-slate-400 text-sm">Authenticating translator credentials...</p>
      </div>
    );
  }

  if (requiresPassword && !roomData) {
    return (
      <div className="max-w-md mx-auto my-12 sm:my-16 px-4">
        <div className="p-7 sm:p-8 bg-slate-900/95 border border-emerald-500/30 rounded-3xl shadow-2xl space-y-6">
          <div className="text-center space-y-3">
            {roomPreview?.organization?.logo_url ? (
              <div className="w-14 h-14 rounded-2xl bg-slate-950 border border-slate-800 p-2 flex items-center justify-center overflow-hidden mx-auto shadow-lg">
                <img
                  src={roomPreview.organization.logo_url}
                  alt={roomPreview.organization.name || 'Organization Logo'}
                  className="w-full h-full object-contain"
                />
              </div>
            ) : (
              <div className="w-14 h-14 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center mx-auto text-emerald-400">
                <Lock className="w-7 h-7" />
              </div>
            )}
            <div className="space-y-1">
              <div className="inline-flex items-center space-x-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-0.5 rounded-full">
                <Radio className="w-3 h-3" />
                <span>{roomPreview?.organization?.name || 'Translator Booth'}</span>
              </div>
              <h2 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">
                {roomPreview?.eventTitle || 'Translator Access Required'}
              </h2>
              {roomPreview?.languageName && (
                <div className="pt-2">
                  <span className="inline-flex items-center space-x-2 px-4 py-1.5 rounded-full bg-amber-500/20 border-2 border-amber-400/70 text-amber-200 font-extrabold text-sm tracking-wide uppercase shadow-lg shadow-amber-500/20 animate-pulse">
                    <Globe className="w-4 h-4 text-amber-300" />
                    <span>
                      {roomPreview.languageName}
                      {roomPreview.languageCode ? ` (${roomPreview.languageCode.toUpperCase()})` : ''}
                    </span>
                  </span>
                </div>
              )}
            </div>
          </div>

          <p className="text-xs text-slate-400 text-center leading-relaxed">
            Enter the event&apos;s translator password shared by your organizer to unlock this broadcast booth.
          </p>

          {passwordError && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 flex items-start space-x-2 text-red-200 text-xs">
              <AlertCircle className="w-4 h-4 text-red-400 flex-shrink-0 mt-0.5" />
              <span>{passwordError}</span>
            </div>
          )}

          <form onSubmit={handlePasswordSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-300 block">
                Event Translator Password
              </label>
              <div className="relative">
                <input
                  type={showAccessPassword ? 'text' : 'password'}
                  required
                  autoFocus
                  placeholder="e.g. VNX-A1B2C3"
                  value={accessPassword}
                  onChange={(e) => setAccessPassword(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 pr-11 text-sm font-mono text-slate-100 placeholder-slate-500 focus:outline-none focus:border-emerald-500 transition"
                />
                <button
                  type="button"
                  onClick={() => setShowAccessPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 transition"
                  title={showAccessPassword ? 'Hide password' : 'Show password'}
                >
                  {showAccessPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={verifyingPassword || !accessPassword.trim()}
              className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-600 disabled:opacity-50 text-white font-bold text-sm flex items-center justify-center space-x-2 transition shadow-lg shadow-emerald-500/20"
            >
              {verifyingPassword ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Verifying...</span>
                </>
              ) : (
                <>
                  <Lock className="w-4 h-4" />
                  <span>Unlock Translator Booth</span>
                </>
              )}
            </button>
          </form>
        </div>
      </div>
    );
  }

  if (error && !roomData) {
    return (
      <div className="max-w-md mx-auto my-16 p-8 bg-slate-900/90 border border-red-500/30 rounded-2xl text-center space-y-4">
        <div className="w-12 h-12 rounded-full bg-red-500/10 text-red-400 flex items-center justify-center mx-auto">
          <AlertCircle className="w-6 h-6" />
        </div>
        <h2 className="text-xl font-bold text-white">Access Denied</h2>
        <p className="text-sm text-slate-300">{error}</p>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto px-3 sm:px-4 py-3 space-y-3">
      {/* Prominent Pulsing Language Confirmation Banner (prevents broadcasting in the wrong language room) */}
      {roomData?.languageName && (
        <div className="flex items-center justify-center gap-2 px-3 py-1.5 rounded-lg bg-amber-500/15 border border-amber-400/70">
          <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping flex-shrink-0" />
          <div className="flex items-center justify-center gap-1.5 text-center animate-pulse">
            <Globe className="w-3.5 h-3.5 text-amber-300 flex-shrink-0" />
            <span className="text-[11px] font-bold uppercase tracking-wider text-amber-200/90">
              Active Language:
            </span>
            <span className="text-sm sm:text-base font-black uppercase tracking-wide text-amber-300">
              {roomData.languageName}
              {roomData.languageCode ? ` (${roomData.languageCode.toUpperCase()})` : ''}
            </span>
          </div>
        </div>
      )}

      {/* Compact Single-Row Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-900/70 border border-slate-800 px-3 py-2 rounded-xl">
        <div className="flex items-center space-x-2.5 min-w-0">
          {roomData?.organization?.logo_url ? (
            <div className="w-8 h-8 rounded-lg bg-slate-950 border border-slate-800 p-1 flex items-center justify-center overflow-hidden flex-shrink-0">
              <img
                src={roomData.organization.logo_url}
                alt={roomData.organization.name || 'Organization Logo'}
                className="w-full h-full object-contain"
              />
            </div>
          ) : roomData?.organization?.name ? (
            <div className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 font-extrabold text-xs flex-shrink-0">
              {roomData.organization.name.slice(0, 2).toUpperCase()}
            </div>
          ) : null}
          <h1
            className="text-xs sm:text-sm font-bold text-white tracking-tight truncate"
            title={
              roomData?.organization?.name
                ? `${roomData.organization.name} • Translator Booth - ${roomData?.eventTitle || ''}`
                : `Translator Booth - ${roomData?.eventTitle || ''}`
            }
          >
            {roomData?.organization?.name ? (
              <>
                <span className="text-emerald-400">{roomData.organization.name} • Translator Booth</span>
                <span className="text-slate-500 mx-1">-</span>
              </>
            ) : (
              <>
                <span className="text-emerald-400">Translator Booth</span>
                <span className="text-slate-500 mx-1">-</span>
              </>
            )}
            <span>{roomData?.eventTitle}</span>
          </h1>
        </div>

        {/* Actions & Live status badge */}
        <div className="flex items-center gap-1.5 flex-shrink-0">
          {roomData?.eventPublicToken && (
            <>
              {/* Language-Specific Audience Link */}
              <button
                onClick={handleCopyLink}
                className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 flex items-center space-x-1 transition active:scale-95"
                title={`Copy ${roomData?.languageName || ''} Audience Link`}
              >
                {copiedLink ? (
                  <>
                    <Check className="w-3 h-3 text-emerald-400" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3 text-blue-400" />
                    <span>Link</span>
                  </>
                )}
              </button>

              {/* Language-Specific QR Code Button */}
              <button
                onClick={() => setIsShareModalOpen(true)}
                className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-400 border border-emerald-500/30 flex items-center space-x-1 transition active:scale-95"
                title={`View ${roomData?.languageName || ''} QR Code`}
              >
                <QrCode className="w-3 h-3 text-emerald-400" />
                <span>QR</span>
              </button>
            </>
          )}

          {isWakeLockActive && (
            <div
              className="p-1 rounded-lg border flex items-center bg-amber-500/10 border-amber-500/30 text-amber-300"
              title="Screen Wake Lock active"
              aria-label="Screen Wake Lock active"
            >
              <Sun className="w-3 h-3 text-amber-400" />
            </div>
          )}

          <div
            className={`px-2.5 py-1 rounded-lg text-[10px] font-bold tracking-wider uppercase flex items-center space-x-1.5 border ${
              broadcastState === 'live'
                ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40 animate-pulse'
                : broadcastState === 'paused'
                ? 'bg-amber-500/20 text-amber-400 border-amber-500/40'
                : broadcastState === 'stopped'
                ? 'bg-slate-800 text-slate-400 border-slate-700'
                : 'bg-slate-800 text-slate-300 border-slate-700'
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                broadcastState === 'live'
                  ? 'bg-emerald-400'
                  : broadcastState === 'paused'
                  ? 'bg-amber-400'
                  : 'bg-slate-500'
              }`}
            />
            <span>{broadcastState.toUpperCase()}</span>
          </div>
        </div>
      </div>

      {/* Error alert if any during broadcast */}
      {error && (
        <div className="px-3 py-2 bg-red-950/40 border border-red-500/40 rounded-lg flex items-center space-x-2 text-xs text-red-200">
          <AlertCircle className="w-4 h-4 text-red-400 flex-shrink-0" />
          <div>
            <strong>Error:</strong> {error}
          </div>
        </div>
      )}

      {/* Main Broadcast Console */}
      <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-4 space-y-4">
        {/* Minimal Icon Statistics Strip */}
        <div className="flex items-center justify-center gap-2 sm:gap-3 text-[11px]">
          <div
            className="inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-full bg-slate-950/80 border border-slate-800 text-slate-200"
            title={`Live Listeners connected to ${roomData?.languageName || 'this'} channel`}
            aria-label={`Live listeners: ${listenerCount}`}
          >
            <Users className="w-3 h-3 text-blue-400" />
            <span className="font-bold tabular-nums">{listenerCount}</span>
          </div>

          <div
            className="inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-full bg-slate-950/80 border border-slate-800 text-slate-200"
            title="Session Duration (authoritative broadcast time)"
            aria-label={`Session duration: ${formatTimer(elapsedSeconds)}`}
          >
            <Clock className="w-3 h-3 text-emerald-400" />
            <span className="font-mono font-bold tabular-nums">{formatTimer(elapsedSeconds)}</span>
          </div>

          <div
            className="inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-full bg-slate-950/80 border border-slate-800 text-slate-200"
            title="Audio Pipeline connection status"
            aria-label={`Audio pipeline status: ${connectionStatus}`}
          >
            <Radio
              className={`w-3 h-3 ${
                connectionStatus === 'connected' ? 'text-emerald-400' : 'text-purple-400'
              }`}
            />
            <span className="font-semibold capitalize">{connectionStatus}</span>
          </div>
        </div>

        {/* Centered Primary Action Controls */}
        <div className="flex flex-wrap items-center justify-center gap-2.5 py-1">
          {broadcastState === 'idle' && (
            <button
              onClick={handleStartBroadcast}
              className="px-6 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-sm flex items-center space-x-2 transition shadow-lg shadow-emerald-500/20"
            >
              <Mic className="w-4 h-4" />
              <span>START LIVE BROADCAST</span>
            </button>
          )}

          {/* Translator Audio Recorder Button */}
          {recordingState === 'idle' && (
            <button
              onClick={handleStartRecording}
              className="px-4 py-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs sm:text-sm flex items-center space-x-2 transition shadow-lg shadow-rose-600/20"
            >
              <span className="w-2.5 h-2.5 rounded-full bg-white animate-pulse" />
              <span>RECORD (MP3)</span>
            </button>
          )}

          {broadcastState === 'live' && (
            <>
              <button
                onClick={handlePauseBroadcast}
                className="px-4 py-2.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 font-bold text-xs sm:text-sm border border-amber-500/30 flex items-center space-x-1.5 transition"
              >
                <Pause className="w-4 h-4" />
                <span>PAUSE</span>
              </button>

              <button
                onClick={handleStopBroadcast}
                className="px-4 py-2.5 rounded-xl bg-red-500/20 hover:bg-red-500/30 text-red-300 font-bold text-xs sm:text-sm border border-red-500/30 flex items-center space-x-1.5 transition"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                <span>STOP</span>
              </button>
            </>
          )}

          {broadcastState === 'paused' && (
            <>
              <button
                onClick={handleResumeBroadcast}
                className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-xs sm:text-sm flex items-center space-x-1.5 transition"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>RESUME</span>
              </button>

              <button
                onClick={handleStopBroadcast}
                className="px-4 py-2.5 rounded-xl bg-red-500/20 hover:bg-red-500/30 text-red-300 font-bold text-xs sm:text-sm border border-red-500/30 flex items-center space-x-1.5 transition"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                <span>STOP</span>
              </button>
            </>
          )}

          {broadcastState === 'stopped' && (
            <div className="text-center space-y-2.5">
              {takeoverNotice ? (
                <div className="px-3 py-2 rounded-lg bg-amber-500/15 border border-amber-400/50 text-amber-200 text-xs font-medium max-w-md mx-auto">
                  {takeoverNotice}
                </div>
              ) : (
                <p className="text-xs text-slate-400 font-medium">Broadcast stopped.</p>
              )}
              <button
                type="button"
                onClick={handleRestartBroadcast}
                disabled={isRestartingBroadcast}
                className="px-6 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 disabled:opacity-50 text-white font-bold text-xs sm:text-sm inline-flex items-center space-x-2 transition shadow-lg shadow-emerald-500/20"
              >
                {isRestartingBroadcast ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Starting...</span>
                  </>
                ) : (
                  <>
                    <Mic className="w-4 h-4" />
                    <span>START BROADCAST AGAIN</span>
                  </>
                )}
              </button>
            </div>
          )}
        </div>

        {/* Microphone & Audio Input Section */}
        <div className="space-y-2.5 pt-3 border-t border-slate-800/80">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xs font-bold text-slate-300 flex items-center space-x-1.5">
              <Mic className="w-3.5 h-3.5 text-emerald-400" />
              <span>Mic Input</span>
              {roomData?.livekitRoomName && (
                <span className="font-mono text-[10px] font-normal text-slate-500 hidden md:inline">
                  • {roomData.livekitRoomName}
                </span>
              )}
            </h2>
            {/* Device Selector */}
            {audioDevices.length > 0 && (
              <div className="flex items-center space-x-1.5 text-xs text-slate-400">
                <Settings className="w-3 h-3" />
                <select
                  value={selectedDeviceId}
                  onChange={(e) => setSelectedDeviceId(e.target.value)}
                  disabled={broadcastState !== 'idle'}
                  className="bg-slate-800 border border-slate-700 rounded-lg px-2 py-1 text-slate-200 text-[11px] focus:outline-none focus:border-emerald-500 disabled:opacity-50 max-w-[200px]"
                >
                  {audioDevices.map((d) => (
                    <option key={d.deviceId} value={d.deviceId}>
                      {d.label || `Microphone ${d.deviceId.slice(0, 5)}`}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Slim Real-time Audio VU Meter */}
          <div className="space-y-1.5 bg-slate-950 px-3 py-2 rounded-lg border border-slate-800">
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span className="flex items-center space-x-1.5">
                <Volume2 className="w-3.5 h-3.5 text-slate-400" />
                <span>Input Level</span>
              </span>
              <span className="font-mono text-emerald-400">{Math.round(audioLevel * 100)}%</span>
            </div>
            <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden flex">
              <div
                className={`h-full transition-all duration-75 ${
                  audioLevel > 0.8
                    ? 'bg-red-500'
                    : audioLevel > 0.5
                    ? 'bg-amber-400'
                    : 'bg-emerald-500'
                }`}
                style={{ width: `${Math.min(100, Math.round(audioLevel * 100))}%` }}
              />
            </div>

            {showNoSignalHint && !showAdvancedAudio && (
              <div className="mt-2 p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-amber-200">
                <div className="flex items-start space-x-2">
                  <AlertCircle className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" />
                  <span>
                    No mic signal detected on standard Mono. If you are using a USB audio interface or mixer, try the Left / Right input fallback.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAdvancedAudio(true)}
                  className="px-3 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-500/40 font-semibold whitespace-nowrap transition flex-shrink-0"
                >
                  Open Advanced Settings
                </button>
              </div>
            )}
          </div>

          {/* Collapsible Advanced Audio Settings (USB Interface L/R Fallback) */}
          <div className="bg-slate-950/60 border border-slate-800 rounded-lg overflow-hidden">
            <button
              type="button"
              onClick={() => setShowAdvancedAudio((prev) => !prev)}
              className="w-full px-3 py-2 flex items-center justify-between text-[11px] font-semibold text-slate-400 hover:text-slate-200 hover:bg-slate-900/60 transition"
            >
              <span className="flex items-center space-x-2">
                <Sliders className="w-3.5 h-3.5 text-slate-400" />
                <span>Advanced Audio Settings</span>
                {useUsbFallback && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30">
                    USB L/R Active ({monoInputChannel === 'left' ? 'L' : 'R'})
                  </span>
                )}
              </span>
              {showAdvancedAudio ? (
                <ChevronUp className="w-4 h-4 text-slate-400" />
              ) : (
                <ChevronDown className="w-4 h-4 text-slate-400" />
              )}
            </button>

            {showAdvancedAudio && (
              <div className="px-4 pb-4 pt-3 border-t border-slate-800/80 space-y-4 text-xs">
                <div className="flex items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="font-semibold text-slate-200 flex items-center space-x-2">
                      <span>USB Audio Interface Fallback (L/R Routing)</span>
                      {switchingAudioMode && <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-400" />}
                    </div>
                    <p className="text-[11px] text-slate-400 leading-relaxed">
                      Enable only if standard Mono picks up no signal from your USB interface or soundboard mixer. Disables browser echo cancellation so Left and Right channels stay discrete.
                    </p>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer flex-shrink-0 mt-0.5">
                    <input
                      type="checkbox"
                      checked={useUsbFallback}
                      disabled={switchingAudioMode}
                      onChange={(e) => handleToggleUsbFallback(e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-10 h-5 bg-slate-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-amber-500"></div>
                  </label>
                </div>

                {useUsbFallback && (
                  <div className="space-y-3 pt-2 border-t border-slate-800/70">
                    {roomData?.useMono !== false && (
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <span className="text-slate-300 font-medium">
                          Mono Input Channel {detectedInputChannels > 0 ? `(${detectedInputChannels} ch detected)` : ''}
                        </span>
                        <div className="inline-flex rounded-lg overflow-hidden border border-slate-700 bg-slate-900">
                          <button
                            type="button"
                            onClick={() => handleSelectMonoChannel('left')}
                            className={`px-3.5 py-1.5 text-xs font-semibold transition ${
                              monoInputChannel === 'left'
                                ? 'bg-emerald-500 text-slate-950'
                                : 'text-slate-300 hover:bg-slate-800'
                            }`}
                          >
                            Left (Ch 1)
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSelectMonoChannel('right')}
                            className={`px-3.5 py-1.5 text-xs font-semibold transition ${
                              monoInputChannel === 'right'
                                ? 'bg-emerald-500 text-slate-950'
                                : 'text-slate-300 hover:bg-slate-800'
                            }`}
                          >
                            Right (Ch 2)
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Dual Left / Right RMS Meters */}
                    <div className="space-y-2 bg-slate-900/70 p-3 rounded-lg border border-slate-800">
                      <div className="flex items-center space-x-2">
                        <span className={`w-4 font-mono font-bold ${monoInputChannel === 'left' || roomData?.useMono === false ? 'text-emerald-400' : 'text-slate-500'}`}>
                          L
                        </span>
                        <div className="flex-1 h-2 bg-slate-800 rounded-full overflow-hidden">
                          <div
                            className={`h-full transition-all duration-75 ${monoInputChannel === 'left' || roomData?.useMono === false ? 'bg-emerald-400' : 'bg-slate-500'}`}
                            style={{ width: `${Math.min(100, Math.round(channelLevels[0] * 100))}%` }}
                          />
                        </div>
                        <span className="w-8 text-right font-mono text-[10px] text-slate-400">
                          {Math.round(channelLevels[0] * 100)}%
                        </span>
                      </div>

                      <div className="flex items-center space-x-2">
                        <span className={`w-4 font-mono font-bold ${monoInputChannel === 'right' || roomData?.useMono === false ? 'text-emerald-400' : 'text-slate-500'}`}>
                          R
                        </span>
                        <div className="flex-1 h-2 bg-slate-800 rounded-full overflow-hidden">
                          <div
                            className={`h-full transition-all duration-75 ${monoInputChannel === 'right' || roomData?.useMono === false ? 'bg-emerald-400' : 'bg-slate-500'}`}
                            style={{ width: `${Math.min(100, Math.round(channelLevels[1] * 100))}%` }}
                          />
                        </div>
                        <span className="w-8 text-right font-mono text-[10px] text-slate-400">
                          {Math.round(channelLevels[1] * 100)}%
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-500 pt-0.5">
                        {roomData?.useMono !== false
                          ? 'Watch which bar moves when you speak, then select Left or Right. Switching L/R is instant without dropping your broadcast.'
                          : 'Stereo event mode preserves both Left and Right channels separately.'}
                      </p>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Audio Recording Error Alert */}
        {recordingError && (
          <div className="p-4 bg-red-950/40 border border-red-500/40 rounded-xl flex items-center justify-between text-sm text-red-200">
            <div className="flex items-center space-x-2">
              <AlertCircle className="w-4 h-4 text-red-400 flex-shrink-0" />
              <span>{recordingError}</span>
            </div>
            <button
              onClick={() => setRecordingError(null)}
              className="text-xs text-red-400 hover:text-red-300 underline ml-4"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Active Audio Recording Panel */}
        {(recordingState === 'recording' || recordingState === 'paused') && (
          <div className="p-5 rounded-2xl bg-rose-950/30 border border-rose-500/40 space-y-4">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="flex items-center space-x-3.5">
                <span
                  className={`w-4 h-4 rounded-full ${
                    recordingState === 'recording'
                      ? 'bg-rose-500 animate-ping'
                      : 'bg-amber-400'
                  }`}
                />
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-rose-300 flex items-center space-x-1.5">
                    <span>{recordingState === 'recording' ? 'Recording Live Microphone' : 'Recording Paused'}</span>
                  </div>
                  <div className="font-mono text-3xl font-black text-white">
                    {formatRecordTimer(recordingSeconds)}
                  </div>
                </div>
              </div>

              <div className="flex items-center space-x-3">
                {recordingState === 'recording' ? (
                  <button
                    onClick={handlePauseRecording}
                    className="px-4 py-2.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 font-semibold text-xs border border-amber-500/30 flex items-center space-x-1.5 transition"
                  >
                    <Pause className="w-4 h-4" />
                    <span>Pause</span>
                  </button>
                ) : (
                  <button
                    onClick={handleResumeRecording}
                    className="px-4 py-2.5 rounded-xl bg-rose-500 hover:bg-rose-600 text-white font-semibold text-xs flex items-center space-x-1.5 transition"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>Resume</span>
                  </button>
                )}

                <button
                  onClick={handleStopRecording}
                  className="px-6 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs flex items-center space-x-2 transition shadow-lg shadow-red-600/30"
                >
                  <Square className="w-4 h-4 fill-current" />
                  <span>STOP & SAVE MP3</span>
                </button>
              </div>
            </div>
            <p className="text-xs text-rose-300/70 text-center sm:text-left">
              Streaming 64 kbps mono MP3 • Auto-saved locally every 5s so long sessions won&apos;t be lost.
            </p>
          </div>
        )}

        {/* Crash Recovery Banner for previously auto-saved IndexedDB recordings */}
        {recordingState === 'idle' && recoverableRecordings.length > 0 && (
          <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
              Saved Local Recordings Found ({recoverableRecordings.length})
            </div>
            <div className="space-y-1.5">
              {recoverableRecordings.slice(0, 3).map((rec) => (
                <div
                  key={rec.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-slate-950/70 border border-slate-800 text-xs"
                >
                  <div className="text-slate-200 font-mono">
                    {formatRecordTimer(rec.durationSeconds || 0)} •{' '}
                    {(rec.totalBytes / (1024 * 1024)).toFixed(2)} MB
                    <span className="ml-2 text-[10px] font-sans text-slate-400">
                      ({new Date(rec.updatedAt || rec.createdAt).toLocaleString([], {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })})
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleRecoverRecording(rec)}
                      disabled={recoveringId === rec.id}
                      className="px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/30 font-semibold text-[11px] flex items-center space-x-1 transition disabled:opacity-50"
                    >
                      <Download className="w-3 h-3" />
                      <span>{recoveringId === rec.id ? 'Preparing...' : 'Download MP3'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDiscardRecovered(rec.id)}
                      className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-red-500/20 text-slate-400 hover:text-red-300 text-[11px] font-semibold transition"
                    >
                      Discard
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Encoding in progress */}
        {recordingState === 'encoding' && (
          <div className="p-6 rounded-2xl bg-slate-950 border border-slate-800 flex items-center justify-center space-x-3 text-slate-300 text-sm">
            <div className="w-5 h-5 rounded-full border-2 border-rose-500 border-t-transparent animate-spin" />
            <span>Finalizing saved MP3 recording...</span>
          </div>
        )}

        {/* Ready to Download MP3 Panel */}
        {recordingState === 'ready' && recordingResult && (
          <div className="p-5 rounded-2xl bg-slate-950 border border-emerald-500/40 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center space-x-2 text-emerald-400 font-bold text-sm uppercase tracking-wider">
                  <CheckCircle className="w-4 h-4" />
                  <span>Audio Recording Ready</span>
                </div>
                <div className="text-xs text-slate-400 font-mono">
                  Duration: <strong className="text-slate-200">{formatRecordTimer(recordingResult.durationSeconds)}</strong> • Size: <strong className="text-slate-200">{(recordingResult.sizeBytes / (1024 * 1024)).toFixed(2)} MB</strong> • Format: <strong className="text-emerald-400">MP3</strong>
                </div>
              </div>

              <div className="flex items-center space-x-3">
                <button
                  onClick={handleDownloadRecording}
                  className="px-6 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-sm flex items-center space-x-2 transition shadow-lg shadow-emerald-500/20"
                >
                  <Download className="w-4 h-4" />
                  <span>DOWNLOAD MP3</span>
                </button>

                <button
                  onClick={handleResetRecording}
                  className="px-4 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold text-xs flex items-center space-x-1.5 transition"
                  title="Start a new recording"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>New Recording</span>
                </button>
              </div>
            </div>

            {/* Audio Preview Player */}
            <div className="pt-3 border-t border-slate-900 space-y-1.5">
              <div className="text-xs text-slate-400">Preview recorded audio:</div>
              <audio controls src={recordingResult.url} className="w-full h-9 rounded-lg" />
            </div>
          </div>
        )}
      </div>

      {/* ==========================================================
          INTERACTIVITY: AUDIENCE ANNOUNCEMENTS CONSOLE (Compact)
         ========================================================== */}
      <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-white flex items-center space-x-2">
            <Megaphone className="w-4 h-4 text-emerald-400" />
            <span>Announcements</span>
            <span className="text-[11px] font-normal text-slate-500">({announcements.length})</span>
          </h2>
          <div className="flex items-center space-x-2">
            {announcements.length > 0 && (
              <button
                type="button"
                onClick={handleResetAnnouncements}
                disabled={isClearingAnnouncements}
                className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-red-500/20 text-slate-300 hover:text-red-300 border border-slate-700 hover:border-red-500/40 text-[10px] font-semibold flex items-center space-x-1 transition disabled:opacity-50"
                title="Clear all broadcasted announcements for this room and audience"
              >
                <RotateCcw className={`w-3 h-3 ${isClearingAnnouncements ? 'animate-spin' : ''}`} />
                <span>{isClearingAnnouncements ? 'Resetting...' : 'Reset'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Compact Quick Template Chips */}
        <div className="flex flex-wrap gap-1.5">
          {[
            '📢 Welcome! Live translation is active.',
            '⏸️ 2-min break, resuming shortly.',
            '📊 Referencing slide presentation.',
            '❓ Q&A session starting.',
            '👋 Session concluded. Thank you!',
          ].map((preset, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => setAnnouncementText(preset)}
              className="px-2.5 py-1 rounded-lg text-[11px] bg-slate-800/80 hover:bg-slate-700 text-slate-300 border border-slate-700/80 hover:border-emerald-500/50 transition active:scale-95"
            >
              {preset}
            </button>
          ))}
        </div>

        {/* Compact Announcement Compose Box */}
        <div className="space-y-2 bg-slate-950/70 p-2.5 rounded-lg border border-slate-800">
          <div className="relative">
            <textarea
              value={announcementText}
              onChange={(e) => setAnnouncementText(e.target.value.slice(0, 300))}
              placeholder={`Message ${roomData?.languageName || 'audience'} listeners...`}
              rows={2}
              className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-xs sm:text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-emerald-500 transition resize-none"
            />
            <div className="absolute bottom-1.5 right-2.5 text-[10px] text-slate-500 font-mono">
              {announcementText.length}/300
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="text-[11px] text-slate-500 truncate">
              {announcementSuccessMsg ? (
                <span className="text-emerald-400 font-semibold inline-flex items-center space-x-1">
                  <CheckCircle className="w-3.5 h-3.5" />
                  <span>{announcementSuccessMsg}</span>
                </span>
              ) : (
                <span>Instant broadcast with chime</span>
              )}
            </div>

            <div className="flex items-center gap-1.5 flex-shrink-0">
              {announcementText.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearAnnouncementText}
                  disabled={isSendingAnnouncement}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-300 font-semibold text-xs flex items-center space-x-1 border border-slate-700 transition"
                  title="Clear draft announcement text"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Clear</span>
                </button>
              )}
              <button
                onClick={() => handleSendAnnouncement()}
                disabled={isSendingAnnouncement || !announcementText.trim()}
                className="px-3.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-600 disabled:opacity-50 text-white font-bold text-xs flex items-center space-x-1.5 transition active:scale-95"
              >
                {isSendingAnnouncement ? (
                  <span>Sending...</span>
                ) : (
                  <>
                    <Send className="w-3.5 h-3.5" />
                    <span>Send</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Compact Announcement History Log */}
        {announcements.length === 0 ? (
          <p className="text-[11px] text-slate-500 text-center py-1">No announcements sent yet.</p>
        ) : (
          <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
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
                    className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-800/80 flex items-start justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-xs text-slate-200 leading-snug break-words">{ann.message}</p>
                    </div>
                    <span className="text-[10px] text-slate-500 font-mono flex-shrink-0">{timeStr}</span>
                  </div>
                );
              })}
          </div>
        )}
      </div>

      {/* Share Audience Link Modal */}
      {isShareModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-md w-full p-6 sm:p-7 space-y-6 shadow-2xl relative text-slate-100">
            <button
              onClick={() => setIsShareModalOpen(false)}
              className="absolute top-5 right-5 p-2 rounded-xl text-slate-400 hover:text-white bg-slate-800/60 hover:bg-slate-800 transition"
              title="Close"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="space-y-1.5 text-center">
              <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center mx-auto shadow-inner">
                <Share2 className="w-6 h-6" />
              </div>
              <div className="flex items-center justify-center space-x-2">
                <h3 className="text-xl font-bold text-white tracking-tight">{roomData?.languageName ? `${roomData.languageName} QR Code & Link` : 'Audience QR Code & Link'}</h3>
                {roomData?.languageName && (
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 text-xs font-bold border border-emerald-500/30">
                    {roomData.languageName}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400 max-w-xs mx-auto">
                Audience members scan this QR code or open the link to automatically enter the {roomData?.languageName || 'selected'} stream with zero language selection required.
              </p>
            </div>

            {/* QR Code Preview */}
            {qrCodeDataUrl && (
              <div className="flex flex-col items-center justify-center space-y-2 py-1">
                <div className="p-3 bg-white rounded-2xl shadow-lg border border-slate-700/40">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={qrCodeDataUrl} alt="Audience QR Code" className="w-40 h-40 rounded-lg" />
                </div>
                <span className="text-[11px] text-slate-400 flex items-center space-x-1">
                  <QrCode className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Scan to listen directly in {roomData?.languageName}</span>
                </span>
                <div className="flex items-center space-x-2 pt-1">
                  <button
                    onClick={handleDownloadQrCode}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold flex items-center space-x-1.5 transition border border-slate-700"
                  >
                    <Download className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Download QR Image</span>
                  </button>
                  <a
                    href={audienceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold flex items-center space-x-1.5 transition border border-slate-700"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-blue-400" />
                    <span>Test Open</span>
                  </a>
                </div>
              </div>
            )}

            {/* Direct Audience Link Input with Copy button */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-300">Audience Direct Link</label>
              <div className="flex items-center space-x-2 bg-slate-950 border border-slate-800 rounded-xl p-1.5 focus-within:border-emerald-500 transition">
                <input
                  type="text"
                  readOnly
                  value={audienceUrl}
                  className="bg-transparent px-3 text-xs text-slate-200 font-mono w-full focus:outline-none select-all"
                />
                <button
                  onClick={handleCopyLink}
                  className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-600 active:scale-95 text-white font-semibold text-xs flex items-center space-x-1.5 transition flex-shrink-0 shadow-md shadow-emerald-500/20"
                >
                  {copiedLink ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-white" />
                      <span>Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Web Share API Button if supported */}
            {typeof navigator !== 'undefined' && 'share' in navigator && (
              <button
                onClick={handleNativeShare}
                className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 active:scale-98 text-slate-200 text-xs font-semibold flex items-center justify-center space-x-2 border border-slate-700 transition"
              >
                <Share2 className="w-3.5 h-3.5 text-emerald-400" />
                <span>Share via App (WhatsApp, Messages...)</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
