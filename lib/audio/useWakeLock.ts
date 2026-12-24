'use client';

import { useEffect, useRef, useState } from 'react';

interface WakeLockSentinelLike {
  released: boolean;
  release: () => Promise<void>;
  addEventListener: (type: 'release', listener: () => void) => void;
  removeEventListener: (type: 'release', listener: () => void) => void;
}

export interface UseWakeLockResult {
  isSupported: boolean;
  isActive: boolean;
}

/**
 * Keeps mobile/desktop displays awake via the Screen Wake Lock API while `enabled` is true.
 * Automatically re-acquires the lock when the user switches back to the tab (`visibilitychange`),
 * and cleanly releases it on stop, exit, or unmount. Gracefully no-ops if unsupported.
 */
export function useWakeLock(enabled: boolean): UseWakeLockResult {
  const [isSupported, setIsSupported] = useState(false);
  const [isActive, setIsActive] = useState(false);
  const sentinelRef = useRef<WakeLockSentinelLike | null>(null);
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;

  useEffect(() => {
    const supported =
      typeof navigator !== 'undefined' &&
      'wakeLock' in navigator &&
      typeof (navigator as any).wakeLock?.request === 'function';
    setIsSupported(supported);
    if (!supported) return;

    let cancelled = false;

    const handleRelease = () => {
      sentinelRef.current = null;
      if (!cancelled) {
        setIsActive(false);
      }
    };

    const requestLock = async () => {
      if (cancelled || !enabledRef.current) return;
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      if (sentinelRef.current && !sentinelRef.current.released) return;

      try {
        const sentinel: WakeLockSentinelLike = await (navigator as any).wakeLock.request('screen');
        if (cancelled || !enabledRef.current) {
          sentinel.release().catch(() => {});
          return;
        }
        sentinelRef.current = sentinel;
        sentinel.addEventListener('release', handleRelease);
        setIsActive(true);
      } catch {
        // Browsers may reject wake lock due to low battery mode, permissions, or non-HTTPS context
        if (!cancelled) {
          setIsActive(false);
        }
      }
    };

    const releaseLock = async () => {
      const current = sentinelRef.current;
      sentinelRef.current = null;
      if (current) {
        try {
          current.removeEventListener('release', handleRelease);
          if (!current.released) {
            await current.release();
          }
        } catch {}
      }
      if (!cancelled) {
        setIsActive(false);
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && enabledRef.current) {
        requestLock();
      }
    };

    if (enabled) {
      requestLock();
      document.addEventListener('visibilitychange', handleVisibilityChange);
    } else {
      releaseLock();
    }

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      releaseLock();
    };
  }, [enabled]);

  return { isSupported, isActive };
}

/**
 * Populates the Media Session API so mobile OSes (iOS Safari / Android Chrome)
 * recognize an active live audio session and keep background playback alive longer.
 */
export function useMediaSession(params: {
  enabled: boolean;
  title?: string;
  artist?: string;
  album?: string;
  playbackState?: 'playing' | 'paused' | 'none';
}) {
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    try {
      if (!params.enabled) {
        navigator.mediaSession.playbackState = 'none';
        return;
      }

      if (typeof MediaMetadata !== 'undefined') {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: params.title || 'VocNix Live Audio Translation',
          artist: params.artist || 'Live Translation Channel',
          album: params.album || 'VocNix',
        });
      }
      navigator.mediaSession.playbackState = params.playbackState || 'playing';
    } catch {
      // Safe fallback for older mobile browsers
    }

    return () => {
      try {
        if ('mediaSession' in navigator) {
          navigator.mediaSession.playbackState = 'none';
        }
      } catch {}
    };
  }, [params.enabled, params.title, params.artist, params.album, params.playbackState]);
}
