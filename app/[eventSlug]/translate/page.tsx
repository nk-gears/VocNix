import type { Metadata } from 'next';
import { AlertCircle } from 'lucide-react';
import { Repository, resolveEventTranslatorPassword } from '@/lib/db/repository';
import { extractEventIdFromSlug } from '@/lib/utils/event-links';
import { getServerSession } from '@/lib/auth/session';
import { hasTranslatorEventUnlockFromServerCookies } from '@/lib/auth/translator-access';
import { buildEventPreviewMetadata } from '@/lib/utils/audience-metadata';
import TranslatorEventPortalClient, {
  TranslatorChannelOption,
} from './TranslatorEventPortalClient';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

interface CommonTranslatePageProps {
  params: { eventSlug: string };
}

export async function generateMetadata({
  params,
}: CommonTranslatePageProps): Promise<Metadata> {
  const eventId = extractEventIdFromSlug(params.eventSlug);
  if (!eventId) {
    return {
      title: 'VocNix Translator Portal',
      description: 'Password-protected translator entry portal for live audio translation.',
    };
  }
  const event = await Repository.getEventById(eventId);
  if (!event) {
    return {
      title: 'VocNix Translator Portal',
      description: 'Password-protected translator entry portal for live audio translation.',
    };
  }
  const baseMeta = buildEventPreviewMetadata({
    event,
    canonicalPath: `/${encodeURIComponent(params.eventSlug)}/translate`,
    ogImageQuery: `id=${encodeURIComponent(event.id)}`,
  });
  const orgName = event.organization?.name?.trim() || 'VocNix';
  const title = `Translator Portal — ${event.title} | ${orgName}`;
  const description = `Password-protected translator portal for ${event.title}. ${baseMeta.description || ''}`.trim();
  return {
    ...baseMeta,
    title,
    description,
    openGraph: {
      ...baseMeta.openGraph,
      title,
      description,
    },
    twitter: {
      ...baseMeta.twitter,
      title,
      description,
    },
  };
}

export default async function CommonEventTranslatePage({
  params,
}: CommonTranslatePageProps) {
  const eventId = extractEventIdFromSlug(params.eventSlug);

  if (!eventId) {
    return (
      <div className="max-w-md mx-auto my-16 p-8 bg-slate-900/90 border border-red-500/30 rounded-3xl text-center space-y-4">
        <AlertCircle className="w-12 h-12 text-red-400 mx-auto" />
        <h2 className="text-xl font-bold text-white">Translator Link Invalid</h2>
        <p className="text-sm text-slate-300">
          This translator portal link could not be recognized. Please check the link shared by your event organizer.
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
          We couldn&apos;t find this event. It may have been removed or the link may be outdated.
        </p>
      </div>
    );
  }

  // Check if authenticated event host (super_admin or owning org admin)
  const session = await getServerSession();
  let isAdminBypass = false;
  if (session?.role === 'super_admin') {
    isAdminBypass = true;
  } else if (session?.role === 'admin') {
    const adminOrg = await Repository.getOrganizationForAdmin(session.userId, session.email);
    if (adminOrg?.id === event.organization_id || session.organizationId === event.organization_id) {
      isAdminBypass = true;
    }
  }

  // Check if unlocked via signed HttpOnly cookie matching the event's current translator password
  const expectedPassword = resolveEventTranslatorPassword(event);
  const isCookieUnlocked = hasTranslatorEventUnlockFromServerCookies(
    event.id,
    expectedPassword
  );
  const isUnlocked = isAdminBypass || isCookieUnlocked;

  // CRITICAL: Only expose secure_room_token links AFTER authentication/unlock.
  // Never pass translator_password to the client component in either state.
  const initialChannels: TranslatorChannelOption[] = isUnlocked
    ? (event.languages || [])
        .map((lang): TranslatorChannelOption | null => {
          const room = (event.rooms || []).find((r) => r.event_language_id === lang.id);
          if (!room?.secure_room_token) return null;
          return {
            id: lang.id,
            languageName: lang.language_name,
            languageCode: lang.language_code,
            roomStatus: room.status || 'idle',
            href: `/translator/room/${room.secure_room_token}`,
          };
        })
        .filter((item): item is TranslatorChannelOption => item !== null)
    : [];

  return (
    <TranslatorEventPortalClient
      eventId={event.id}
      eventTitle={event.title}
      eventDescription={event.description}
      eventStatus={event.status}
      useMono={event.use_mono !== false && event.useMono !== false}
      languageCount={(event.languages || []).length}
      organization={
        event.organization
          ? {
              name: event.organization.name,
              logo_url: event.organization.logo_url,
            }
          : null
      }
      initialUnlocked={isUnlocked}
      initialIsAdminBypass={isAdminBypass}
      initialChannels={initialChannels}
    />
  );
}
