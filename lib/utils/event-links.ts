export function slugifyEventName(title: string): string {
  const slug = (title || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
    .replace(/-+$/g, '');
  return slug || 'event';
}

export function buildCommonAudiencePath(event: { id: string; title: string }): string {
  return `/${slugifyEventName(event.title)}-${event.id}/listen`;
}

export function buildCommonTranslatorPath(event: { id: string; title: string }): string {
  return `/${slugifyEventName(event.title)}-${event.id}/translate`;
}

const UUID_SUFFIX_REGEX = /([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;

export function extractEventIdFromSlug(eventSlug: string): string | null {
  if (!eventSlug || typeof eventSlug !== 'string') return null;
  const decoded = decodeURIComponent(eventSlug).trim();
  const match = decoded.match(UUID_SUFFIX_REGEX);
  return match ? match[1] : null;
}
