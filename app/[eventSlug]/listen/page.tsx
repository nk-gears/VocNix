import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Globe, Headphones, Radio, ArrowRight, AlertCircle } from 'lucide-react';
import { Repository } from '@/lib/db/repository';
import { extractEventIdFromSlug } from '@/lib/utils/event-links';
import {
  buildEventPreviewMetadata,
  buildFallbackEventMetadata,
  resolveSelectedLanguage,
} from '@/lib/utils/audience-metadata';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

interface CommonListenPageProps {
  params: { eventSlug: string };
  searchParams?: { lang?: string; room?: string };
}

export async function generateMetadata({
  params,
  searchParams,
}: CommonListenPageProps): Promise<Metadata> {
  const eventId = extractEventIdFromSlug(params.eventSlug);
  if (!eventId) {
    return buildFallbackEventMetadata();
  }

  try {
    const event = await Repository.getEventById(eventId);
    if (!event) {
      return buildFallbackEventMetadata();
    }

    const selectedLanguage = resolveSelectedLanguage(event, searchParams);
    const queryParts: string[] = [];
    if (searchParams?.lang?.trim()) {
      queryParts.push(`lang=${encodeURIComponent(searchParams.lang.trim())}`);
    } else if (searchParams?.room?.trim()) {
      queryParts.push(`room=${encodeURIComponent(searchParams.room.trim())}`);
    }
    const qs = queryParts.length > 0 ? `?${queryParts.join('&')}` : '';

    return buildEventPreviewMetadata({
      event,
      canonicalPath: `/${encodeURIComponent(params.eventSlug)}/listen${qs}`,
      ogImageQuery: `id=${encodeURIComponent(event.id)}`,
      selectedLanguage,
    });
  } catch {
    return buildFallbackEventMetadata();
  }
}

export default async function CommonEventListenPage({ params, searchParams }: CommonListenPageProps) {
  const eventId = extractEventIdFromSlug(params.eventSlug);

  if (!eventId) {
    return (
      <div className="max-w-md mx-auto my-16 p-8 bg-slate-900/90 border border-red-500/30 rounded-3xl text-center space-y-4">
        <AlertCircle className="w-12 h-12 text-red-400 mx-auto" />
        <h2 className="text-xl font-bold text-white">Event Link Invalid</h2>
        <p className="text-sm text-slate-300">
          This event listening link could not be recognized. Please check the link shared by your event organizer.
        </p>
      </div>
    );
  }

  const event = await Repository.getEventById(eventId);

  if (!event) {
    return (
      <div className="max-w-md mx-auto my-16 p-8 bg-slate-900/90 border border-red-500/30 rounded-3xl text-center space-y-4">
        <AlertCircle className="w-12 h-12 text-red-400 mx-auto" />
        <h2 className="text-xl font-bold text-white">Event Not Found</h2>
        <p className="text-sm text-slate-300">
          We couldn&apos;t find this live event. It may have been removed or the link may be outdated.
        </p>
      </div>
    );
  }

  // If the querystring already specifies a language or room, redirect directly to the locked listening link
  const langParam = searchParams?.lang?.trim();
  const roomParam = searchParams?.room?.trim();
  if (langParam) {
    redirect(`/listen/${event.public_access_token}?lang=${encodeURIComponent(langParam)}`);
  }
  if (roomParam) {
    redirect(`/listen/${event.public_access_token}?room=${encodeURIComponent(roomParam)}`);
  }

  const isClosed = event.status === 'ended' || event.status === 'expired';
  const isMono = event.use_mono !== false && event.useMono !== false;

  // Build safe public language options (never expose translator_password or secure_room_token)
  const languageOptions = (event.languages || []).map((lang) => {
    const room = (event.rooms || []).find((r) => r.event_language_id === lang.id);
    const isLive = room?.status === 'live';
    return {
      id: lang.id,
      name: lang.language_name,
      code: lang.language_code,
      isLive,
      href: `/listen/${event.public_access_token}?lang=${encodeURIComponent(lang.language_code)}`,
    };
  });

  return (
    <div className="max-w-xl mx-auto px-4 py-8 sm:py-12 space-y-6">
      {/* Event Header Card */}
      <div className="bg-slate-900/75 border border-slate-800 rounded-3xl p-6 sm:p-8 text-center space-y-4 shadow-xl backdrop-blur">
        {event.organization?.logo_url ? (
          <div className="flex justify-center">
            <div className="w-16 h-16 rounded-2xl bg-slate-950 border border-slate-800 p-2 flex items-center justify-center overflow-hidden shadow-lg">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={event.organization.logo_url}
                alt={event.organization.name || 'Organization Logo'}
                className="w-full h-full object-contain"
              />
            </div>
          </div>
        ) : event.organization?.name ? (
          <div className="flex justify-center">
            <div className="w-16 h-16 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 font-extrabold text-xl shadow-lg">
              {event.organization.name.slice(0, 2).toUpperCase()}
            </div>
          </div>
        ) : null}

        <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-semibold">
          <Radio className="w-3.5 h-3.5 animate-pulse" />
          <span>
            {event.organization?.name
              ? `${event.organization.name.toUpperCase()} • VOCNIX LIVE`
              : 'VOCNIX LIVE BROADCAST'}
          </span>
        </div>

        <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
          {event.title}
        </h1>
        {event.description && (
          <p className="text-sm text-slate-400 max-w-md mx-auto">{event.description}</p>
        )}

        <div className="inline-flex items-center space-x-1.5 text-[11px] font-medium text-emerald-400/90 bg-slate-950/60 border border-slate-800 px-3 py-1 rounded-full">
          <Headphones className="w-3.5 h-3.5" />
          <span>{isMono ? 'Mono Audio (Data Saver)' : 'Stereo Audio'} • No login required</span>
        </div>
      </div>

      {/* Language Selection Panel */}
      {isClosed ? (
        <div className="bg-slate-900/90 border border-slate-800 rounded-3xl p-8 text-center space-y-3 shadow-xl">
          <AlertCircle className="w-10 h-10 text-amber-400 mx-auto" />
          <h2 className="text-lg font-bold text-white">This Event Has Ended</h2>
          <p className="text-xs text-slate-400">
            Live translation audio channels are closed for this session.
          </p>
        </div>
      ) : (
        <div className="bg-slate-900/90 border border-slate-800 rounded-3xl p-6 sm:p-8 space-y-5 shadow-2xl">
          <div className="space-y-1.5 border-b border-slate-800 pb-4 text-center sm:text-left">
            <div className="inline-flex items-center space-x-1.5 text-xs font-bold uppercase tracking-wider text-emerald-400 bg-emerald-500/10 px-2.5 py-1 rounded-lg border border-emerald-500/20">
              <Globe className="w-3.5 h-3.5" />
              <span>Choose Your Language</span>
            </div>
            <h2 className="text-xl font-bold text-white tracking-tight">
              Tap a Language to Start Listening
            </h2>
            <p className="text-xs text-slate-400">
              Select your preferred language below to jump straight into the live audio stream.
            </p>
          </div>

          {languageOptions.length === 0 ? (
            <div className="p-6 text-center rounded-2xl border border-dashed border-slate-800 text-xs text-slate-400">
              No translation language channels have been configured for this event yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {languageOptions.map((lang) => (
                <Link
                  key={lang.id}
                  href={lang.href}
                  className="group p-4 rounded-2xl bg-slate-950/80 hover:bg-emerald-500/15 border border-slate-800 hover:border-emerald-500/60 transition flex items-center justify-between shadow-sm active:scale-[0.99]"
                >
                  <div className="space-y-1 text-left">
                    <div className="flex items-center space-x-2">
                      <span className="font-bold text-base text-white group-hover:text-emerald-200 transition">
                        {lang.name}
                      </span>
                      <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 border border-slate-700">
                        {lang.code}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 flex items-center space-x-1.5">
                      <span
                        className={`w-2 h-2 rounded-full ${
                          lang.isLive ? 'bg-emerald-400 animate-pulse' : 'bg-slate-600'
                        }`}
                      />
                      <span>{lang.isLive ? 'Live now' : 'Ready'}</span>
                    </div>
                  </div>
                  <div className="w-8 h-8 rounded-full bg-slate-900 group-hover:bg-emerald-500 text-slate-400 group-hover:text-slate-950 border border-slate-700 group-hover:border-emerald-400 flex items-center justify-center transition">
                    <ArrowRight className="w-4 h-4" />
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
