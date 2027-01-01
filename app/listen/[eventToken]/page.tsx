import type { Metadata } from 'next';
import { Repository } from '@/lib/db/repository';
import {
  buildEventPreviewMetadata,
  buildFallbackEventMetadata,
  resolveSelectedLanguage,
} from '@/lib/utils/audience-metadata';
import AudienceListenClient from './AudienceListenClient';
import { isLiveTranscriptEnabled } from '@/lib/config/features';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

interface AudiencePageProps {
  params: { eventToken: string };
  searchParams?: { lang?: string; room?: string };
}

export async function generateMetadata({
  params,
  searchParams,
}: AudiencePageProps): Promise<Metadata> {
  const eventToken = params?.eventToken?.trim();
  if (!eventToken) {
    return buildFallbackEventMetadata();
  }

  try {
    const event = await Repository.getEventByPublicToken(eventToken);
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
      canonicalPath: `/listen/${encodeURIComponent(eventToken)}${qs}`,
      ogImageQuery: `token=${encodeURIComponent(eventToken)}`,
      selectedLanguage,
    });
  } catch {
    return buildFallbackEventMetadata();
  }
}

export default function AudienceListenPage() {
  const liveTranscriptEnabled = isLiveTranscriptEnabled();
  return <AudienceListenClient liveTranscriptEnabled={liveTranscriptEnabled} />;
}
