'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  Mic,
  Lock,
  Eye,
  EyeOff,
  Loader2,
  AlertCircle,
  Globe,
  ArrowRight,
  Radio,
  LogOut,
} from 'lucide-react';

export interface TranslatorChannelOption {
  id: string;
  languageName: string;
  languageCode: string;
  roomStatus: string;
  href: string;
}

interface TranslatorEventPortalClientProps {
  eventId: string;
  eventTitle: string;
  eventDescription?: string;
  eventStatus: string;
  useMono: boolean;
  languageCount: number;
  organization: { name: string; logo_url?: string } | null;
  initialUnlocked: boolean;
  initialIsAdminBypass: boolean;
  initialChannels: TranslatorChannelOption[];
}

export default function TranslatorEventPortalClient({
  eventId,
  eventTitle,
  eventDescription,
  eventStatus,
  useMono,
  languageCount,
  organization,
  initialUnlocked,
  initialIsAdminBypass,
  initialChannels,
}: TranslatorEventPortalClientProps) {
  const [unlocked, setUnlocked] = useState(initialUnlocked);
  const [channels, setChannels] = useState<TranslatorChannelOption[]>(initialChannels);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [locking, setLocking] = useState(false);

  const isClosed = eventStatus === 'ended' || eventStatus === 'expired';

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password.trim()) {
      setError('Please enter the event translator password.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`/api/translator/event/${encodeURIComponent(eventId)}/unlock`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: password.trim() }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setError(data.error || 'Incorrect translator password.');
        setSubmitting(false);
        return;
      }

      setChannels(data.channels || []);
      setUnlocked(true);
      setPassword('');
    } catch (err: any) {
      setError(err.message || 'Network error while verifying password.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLock = async () => {
    setLocking(true);
    try {
      await fetch(`/api/translator/event/${encodeURIComponent(eventId)}/unlock`, {
        method: 'DELETE',
      });
    } catch {}
    setUnlocked(false);
    setChannels([]);
    setPassword('');
    setError(null);
    setLocking(false);
  };

  return (
    <div className="max-w-xl mx-auto px-4 py-8 sm:py-12 space-y-6">
      {/* Event Header Card */}
      <div className="bg-slate-900/75 border border-slate-800 rounded-3xl p-6 sm:p-8 text-center space-y-4 shadow-xl backdrop-blur">
        {organization?.logo_url ? (
          <div className="flex justify-center">
            <div className="w-16 h-16 rounded-2xl bg-slate-950 border border-slate-800 p-2 flex items-center justify-center overflow-hidden shadow-lg">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={organization.logo_url}
                alt={organization.name || 'Organization Logo'}
                className="w-full h-full object-contain"
              />
            </div>
          </div>
        ) : organization?.name ? (
          <div className="flex justify-center">
            <div className="w-16 h-16 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 font-extrabold text-xl shadow-lg">
              {organization.name.slice(0, 2).toUpperCase()}
            </div>
          </div>
        ) : null}

        <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/25 text-amber-300 text-xs font-semibold">
          <Radio className="w-3.5 h-3.5 animate-pulse" />
          <span>
            {organization?.name
              ? `${organization.name.toUpperCase()} • TRANSLATOR PORTAL`
              : 'VOCNIX TRANSLATOR PORTAL'}
          </span>
        </div>

        <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
          {eventTitle}
        </h1>
        {eventDescription && (
          <p className="text-sm text-slate-400 max-w-md mx-auto">{eventDescription}</p>
        )}

        <div className="inline-flex items-center space-x-1.5 text-[11px] font-medium text-emerald-400/90 bg-slate-950/60 border border-slate-800 px-3 py-1 rounded-full">
          <Mic className="w-3.5 h-3.5" />
          <span>
            {useMono ? 'Mono Audio (Data Saver)' : 'Stereo Audio'} • {languageCount}{' '}
            {languageCount === 1 ? 'language' : 'languages'}
          </span>
        </div>
      </div>

      {/* Closed event notice */}
      {isClosed ? (
        <div className="bg-slate-900/90 border border-slate-800 rounded-3xl p-8 text-center space-y-3 shadow-xl">
          <AlertCircle className="w-10 h-10 text-amber-400 mx-auto" />
          <h2 className="text-lg font-bold text-white">This Event Has Ended</h2>
          <p className="text-xs text-slate-400">
            Translator broadcast rooms are closed for this event.
          </p>
        </div>
      ) : !unlocked ? (
        /* Password Gate */
        <div className="bg-slate-900/90 border border-slate-800 rounded-3xl p-6 sm:p-8 space-y-5 shadow-2xl">
          <div className="space-y-1.5 text-center">
            <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center mx-auto mb-2">
              <Lock className="w-6 h-6 text-amber-400" />
            </div>
            <h2 className="text-xl font-bold text-white tracking-tight">
              Translator Access Password
            </h2>
            <p className="text-xs text-slate-400 max-w-sm mx-auto">
              Enter the event password shared by your organizer to view and launch your language broadcast booth.
            </p>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/30 flex items-center space-x-2 text-red-300 text-xs">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleUnlock} className="space-y-4">
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter event translator password"
                autoComplete="off"
                autoFocus
                className="w-full bg-slate-950 border border-slate-700 rounded-xl pl-4 pr-11 py-3 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500 font-mono"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-3 top-3 text-slate-400 hover:text-white transition"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
              </button>
            </div>

            <button
              type="submit"
              disabled={submitting || !password.trim()}
              className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-600 disabled:opacity-50 text-slate-950 font-bold text-sm flex items-center justify-center space-x-2 transition shadow-lg shadow-emerald-500/20"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Verifying...</span>
                </>
              ) : (
                <>
                  <span>Unlock Language Channels</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>
        </div>
      ) : (
        /* Unlocked Language Selector */
        <div className="bg-slate-900/90 border border-slate-800 rounded-3xl p-6 sm:p-8 space-y-5 shadow-2xl">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-slate-800 pb-4">
            <div className="space-y-1.5">
              <div className="inline-flex items-center space-x-1.5 text-xs font-bold uppercase tracking-wider text-emerald-400 bg-emerald-500/10 px-2.5 py-1 rounded-lg border border-emerald-500/20">
                <Globe className="w-3.5 h-3.5" />
                <span>Select Your Language Booth</span>
              </div>
              <h2 className="text-xl font-bold text-white tracking-tight">
                Tap a Language to Start Translating
              </h2>
              <p className="text-xs text-slate-400">
                {initialIsAdminBypass
                  ? 'Signed in as event host — password check bypassed automatically.'
                  : 'Verified for this event — you will go straight into your broadcast booth without re-entering the password.'}
              </p>
            </div>

            {!initialIsAdminBypass && (
              <button
                type="button"
                onClick={handleLock}
                disabled={locking}
                className="self-start px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 text-[11px] font-semibold flex items-center space-x-1.5 transition shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Lock</span>
              </button>
            )}
          </div>

          {channels.length === 0 ? (
            <div className="p-6 text-center rounded-2xl border border-dashed border-slate-800 text-xs text-slate-400">
              No translation language rooms have been configured for this event yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {channels.map((lang) => {
                const isLive = lang.roomStatus === 'live';
                return (
                  <Link
                    key={lang.id}
                    href={lang.href}
                    prefetch={false}
                    className="group p-4 rounded-2xl bg-slate-950/80 hover:bg-emerald-500/15 border border-slate-800 hover:border-emerald-500/60 transition flex items-center justify-between shadow-sm active:scale-[0.99]"
                  >
                    <div className="space-y-1 text-left">
                      <div className="flex items-center space-x-2">
                        <span className="font-bold text-base text-white group-hover:text-emerald-200 transition">
                          {lang.languageName}
                        </span>
                        <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 border border-slate-700">
                          {lang.languageCode}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400 flex items-center space-x-1.5">
                        <span
                          className={`w-2 h-2 rounded-full ${
                            isLive ? 'bg-red-400 animate-pulse' : 'bg-emerald-500/70'
                          }`}
                        />
                        <span>{isLive ? 'On air now' : 'Ready to broadcast'}</span>
                      </div>
                    </div>
                    <div className="w-8 h-8 rounded-full bg-slate-900 group-hover:bg-emerald-500 text-slate-400 group-hover:text-slate-950 border border-slate-700 group-hover:border-emerald-400 flex items-center justify-center transition">
                      <ArrowRight className="w-4 h-4" />
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
