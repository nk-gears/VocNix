import type { Metadata } from 'next';
import { headers } from 'next/headers';
import type { Event, EventLanguage, Organization, TranslationRoom } from '@/lib/types/database';

export type PublicPreviewEvent = Event & {
  languages: EventLanguage[];
  rooms: TranslationRoom[];
  organization?: Organization | null;
};

export interface SelectedLanguageInfo {
  languageName: string;
  languageCode: string;
}

export function getPublicOrigin(): string {
  try {
    const hdrs = headers();
    const forwardedHost = hdrs.get('x-forwarded-host')?.split(',')[0]?.trim();
    const host = forwardedHost || hdrs.get('host')?.split(',')[0]?.trim();
    const forwardedProto = hdrs.get('x-forwarded-proto')?.split(',')[0]?.trim();

    if (host) {
      const isLocal =
        host.startsWith('localhost') ||
        host.startsWith('127.0.0.1') ||
        host.endsWith('.local');
      const proto = forwardedProto || (isLocal ? 'http' : 'https');
      return `${proto}://${host}`;
    }
  } catch {
    // Fallback when called outside request context
  }

  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (configured) {
    return configured.replace(/\/+$/, '');
  }
  return 'https://vocnix.site';
}

export function resolveSelectedLanguage(
  event: PublicPreviewEvent,
  searchParams?: { lang?: string; room?: string }
): SelectedLanguageInfo | null {
  const langParam = searchParams?.lang?.trim().toLowerCase();
  const roomParam = searchParams?.room?.trim();
  const languages = event.languages || [];

  if (langParam) {
    const match = languages.find(
      (l) =>
        l.language_code.toLowerCase() === langParam ||
        l.language_name.toLowerCase() === langParam
    );
    if (match) {
      return {
        languageName: match.language_name,
        languageCode: match.language_code,
      };
    }
  }

  if (roomParam) {
    const room = (event.rooms || []).find((r) => r.id === roomParam);
    if (room) {
      const match = languages.find((l) => l.id === room.event_language_id);
      if (match) {
        return {
          languageName: match.language_name,
          languageCode: match.language_code,
        };
      }
    }
  }

  return null;
}

function truncateText(input: string, maxLen: number): string {
  const clean = input.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, Math.max(0, maxLen - 1)).trimEnd()}…`;
}

export function buildEventPreviewDescription(
  event: PublicPreviewEvent,
  selectedLanguage?: SelectedLanguageInfo | null
): string {
  const languageNames = (event.languages || [])
    .map((l) => l.language_name?.trim())
    .filter((name): name is string => Boolean(name));

  const uniqueLanguages = Array.from(new Set(languageNames));
  const rawDesc = (event.description || '').replace(/\s+/g, ' ').trim();

  const langSuffix =
    uniqueLanguages.length > 0
      ? selectedLanguage
        ? `Listen in ${selectedLanguage.languageName} • Available translations: ${uniqueLanguages.join(', ')}`
        : `Available translations: ${uniqueLanguages.join(', ')}`
      : 'Live human audio translation • No login required';

  if (!rawDesc) {
    return truncateText(langSuffix, 260);
  }

  // Reserve room so both event description and available translations appear in WhatsApp previews
  const maxDescLen = Math.max(80, 250 - Math.min(langSuffix.length, 130) - 3);
  const clippedDesc = truncateText(rawDesc, maxDescLen);
  return truncateText(`${clippedDesc} • ${langSuffix}`, 280);
}

export function buildEventPreviewMetadata(params: {
  event: PublicPreviewEvent;
  canonicalPath: string;
  ogImageQuery: string;
  selectedLanguage?: SelectedLanguageInfo | null;
}): Metadata {
  const { event, canonicalPath, ogImageQuery, selectedLanguage } = params;
  const origin = getPublicOrigin();
  const orgName = event.organization?.name?.trim() || 'VocNix';

  const titleCore = selectedLanguage
    ? `${event.title} (${selectedLanguage.languageName})`
    : event.title;
  const fullTitle = `${titleCore} — ${orgName}`;
  const description = buildEventPreviewDescription(event, selectedLanguage);

  const langStamp = (event.languages || [])
    .map((l) => (l.language_code || '').toLowerCase())
    .sort()
    .join('-');
  const rawStamp = [
    event.updated_at || event.created_at || '1',
    event.organization?.updated_at || '',
    langStamp,
  ].join('|');
  const versionStamp = encodeURIComponent(rawStamp);
  const langQuery = selectedLanguage?.languageCode
    ? `&lang=${encodeURIComponent(selectedLanguage.languageCode)}`
    : '';
  const ogImageUrl = `${origin}/api/og/event?${ogImageQuery}${langQuery}&v=${versionStamp}`;
  const canonicalUrl = `${origin}${canonicalPath}`;

  return {
    title: fullTitle,
    description,
    openGraph: {
      title: fullTitle,
      description,
      url: canonicalUrl,
      siteName: `${orgName} • VocNix Live`,
      type: 'website',
      images: [
        {
          url: ogImageUrl,
          width: 1200,
          height: 630,
          alt: `${event.title} — Live Audio Translation`,
          type: 'image/png',
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: fullTitle,
      description,
      images: [ogImageUrl],
    },
  };
}

export function buildFallbackEventMetadata(): Metadata {
  return {
    title: 'VocNix – Live Audio Translation Event',
    description: 'Join this live human audio translation broadcast. No login required.',
  };
}
