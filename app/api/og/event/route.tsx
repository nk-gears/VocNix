import { ImageResponse } from 'next/og';
import { NextRequest } from 'next/server';
import { Repository } from '@/lib/db/repository';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const fetchCache = 'force-no-store';

const MAX_LOGO_BYTES = 2 * 1024 * 1024; // 2 MB cap
const LOGO_FETCH_TIMEOUT_MS = 2500;
const SUPPORTED_SATORI_MIMES = new Set(['image/png', 'image/jpeg', 'image/jpg', 'image/gif']);

function isDisallowedHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === 'localhost' ||
    lower === '127.0.0.1' ||
    lower === '0.0.0.0' ||
    lower === '::1' ||
    lower.endsWith('.local') ||
    lower === '169.254.169.254' ||
    lower.startsWith('10.') ||
    lower.startsWith('192.168.')
  ) {
    return true;
  }
  const match172 = lower.match(/^172\.(\d+)\./);
  if (match172) {
    const second = Number(match172[1]);
    if (second >= 16 && second <= 31) return true;
  }
  return false;
}

/**
 * Safely resolves an organization logo to a Satori-compatible PNG/JPEG/GIF data URI.
 * Satori (next/og) does not support WebP inside <img>, so WebP/unreadable/SVG logos
 * return null and the card falls back cleanly to a crisp initials badge.
 */
async function resolveLogoDataUri(logoUrl?: string | null): Promise<string | null> {
  const trimmed = (logoUrl || '').trim();
  if (!trimmed) return null;

  // Inline base64 data URI
  if (trimmed.startsWith('data:')) {
    const mimeMatch = trimmed.match(/^data:([^;,]+)[;,]/i);
    const mime = mimeMatch ? mimeMatch[1].toLowerCase() : '';
    if (SUPPORTED_SATORI_MIMES.has(mime) && trimmed.length <= MAX_LOGO_BYTES * 1.4) {
      return trimmed;
    }
    return null;
  }

  // Only allow safe http(s) URLs
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return null;
  }
  if (isDisallowedHost(parsed.hostname)) {
    return null;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), LOGO_FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(parsed.toString(), {
      signal: controller.signal,
      headers: { Accept: 'image/png, image/jpeg, image/gif' },
    });
    if (!res.ok) return null;

    const rawContentType = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    const contentLength = Number(res.headers.get('content-length') || 0);
    if (contentLength > MAX_LOGO_BYTES) return null;

    const normalizedMime = rawContentType === 'image/jpg' ? 'image/jpeg' : rawContentType;
    if (!SUPPORTED_SATORI_MIMES.has(normalizedMime)) {
      return null;
    }

    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.byteLength === 0 || buf.byteLength > MAX_LOGO_BYTES) return null;

    return `data:${normalizedMime};base64,${buf.toString('base64')}`;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

function clamp(text: string, maxLen: number): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, Math.max(0, maxLen - 1)).trimEnd()}…`;
}

function getOrgInitials(name?: string | null): string {
  const clean = (name || '').trim();
  if (!clean) return 'VN';
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase();
}

export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl;
  const token = searchParams.get('token')?.trim();
  const id = searchParams.get('id')?.trim();
  const langParam = searchParams.get('lang')?.trim().toLowerCase();

  let event = null;
  try {
    if (token) {
      event = await Repository.getEventByPublicToken(token);
    } else if (id) {
      event = await Repository.getEventById(id);
    }
  } catch {
    event = null;
  }

  const eventTitle = event ? clamp(event.title || 'Live Translation Event', 80) : 'VocNix Live Audio Translation';
  const eventDescription = event?.description
    ? clamp(event.description, 155)
    : 'Real-time human audio translation directly in your browser. Tap to listen — no login required.';
  const orgName = event?.organization?.name?.trim() || 'VocNix';
  const logoDataUri = event ? await resolveLogoDataUri(event.organization?.logo_url) : null;
  const initials = getOrgInitials(orgName);

  const uniqueLanguages = event
    ? Array.from(
        new Map(
          (event.languages || [])
            .filter((l) => l.language_name?.trim())
            .map((l) => [l.language_name.trim().toLowerCase(), { name: l.language_name.trim(), code: (l.language_code || '').toLowerCase() }])
        ).values()
      )
    : [];

  const maxVisibleLangs = 6;
  const visibleLangs = uniqueLanguages.slice(0, maxVisibleLangs);
  const remainingLangs = Math.max(0, uniqueLanguages.length - maxVisibleLangs);
  const titleFontSize = eventTitle.length > 52 ? 42 : eventTitle.length > 34 ? 48 : 56;

  const imageResponse = new ImageResponse(
    (
      <div
        style={{
          width: '1200px',
          height: '630px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          background: 'linear-gradient(135deg, #020617 0%, #0f172a 55%, #064e3b 100%)',
          padding: '54px 60px',
          fontFamily: 'system-ui, -apple-system, sans-serif',
          color: '#ffffff',
          position: 'relative',
        }}
      >
        {/* Top Row: Organization Logo + Name + Live Pill */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            width: '100%',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center' }}>
            {logoDataUri ? (
              <div
                style={{
                  width: '84px',
                  height: '84px',
                  borderRadius: '20px',
                  backgroundColor: '#ffffff',
                  border: '2px solid rgba(255,255,255,0.2)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  overflow: 'hidden',
                  marginRight: '22px',
                  padding: '6px',
                }}
              >
                <img
                  src={logoDataUri}
                  alt={orgName}
                  width={72}
                  height={72}
                  style={{ objectFit: 'contain', width: '72px', height: '72px' }}
                />
              </div>
            ) : (
              <div
                style={{
                  width: '84px',
                  height: '84px',
                  borderRadius: '20px',
                  backgroundColor: 'rgba(16,185,129,0.18)',
                  border: '2px solid rgba(52,211,153,0.45)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginRight: '22px',
                  color: '#34d399',
                  fontSize: '32px',
                  fontWeight: 800,
                }}
              >
                {initials}
              </div>
            )}

            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <div
                style={{
                  fontSize: '28px',
                  fontWeight: 700,
                  color: '#f8fafc',
                  display: 'flex',
                }}
              >
                {clamp(orgName, 36)}
              </div>
              <div
                style={{
                  fontSize: '18px',
                  color: '#94a3b8',
                  marginTop: '4px',
                  display: 'flex',
                }}
              >
                Live Audio Translation
              </div>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              backgroundColor: 'rgba(16,185,129,0.16)',
              border: '1.5px solid rgba(52,211,153,0.45)',
              color: '#6ee7b7',
              padding: '10px 20px',
              borderRadius: '999px',
              fontSize: '18px',
              fontWeight: 700,
              letterSpacing: '0.06em',
            }}
          >
            <div
              style={{
                width: '10px',
                height: '10px',
                borderRadius: '999px',
                backgroundColor: '#34d399',
                marginRight: '10px',
                display: 'flex',
              }}
            />
            LIVE AUDIO
          </div>
        </div>

        {/* Middle Section: Event Name & Description */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            marginTop: '12px',
            marginBottom: '12px',
          }}
        >
          <div
            style={{
              fontSize: `${titleFontSize}px`,
              fontWeight: 800,
              lineHeight: 1.12,
              color: '#ffffff',
              letterSpacing: '-0.02em',
              display: 'flex',
            }}
          >
            {eventTitle}
          </div>
          <div
            style={{
              fontSize: '24px',
              lineHeight: 1.4,
              color: '#cbd5e1',
              marginTop: '18px',
              maxWidth: '1020px',
              display: 'flex',
            }}
          >
            {eventDescription}
          </div>
        </div>

        {/* Bottom Row: Available Translation Language Pills */}
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-end',
            justifyContent: 'space-between',
            width: '100%',
            borderTop: '1px solid rgba(148,163,184,0.22)',
            paddingTop: '24px',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', maxWidth: '890px' }}>
            <div
              style={{
                fontSize: '14px',
                fontWeight: 700,
                letterSpacing: '0.12em',
                color: '#34d399',
                textTransform: 'uppercase',
                marginBottom: '12px',
                display: 'flex',
              }}
            >
              {visibleLangs.length > 0 ? 'AVAILABLE TRANSLATIONS' : 'AUDIO TRANSLATION BROADCAST'}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center' }}>
              {visibleLangs.length > 0 ? (
                <>
                  {visibleLangs.map((lang) => {
                    const isSelected = Boolean(
                      langParam &&
                        (lang.code === langParam || lang.name.toLowerCase() === langParam)
                    );
                    return (
                      <div
                        key={lang.name}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          padding: '8px 18px',
                          borderRadius: '999px',
                          backgroundColor: isSelected
                            ? '#10b981'
                            : 'rgba(15,23,42,0.85)',
                          border: isSelected
                            ? '1.5px solid #6ee7b7'
                            : '1.5px solid rgba(52,211,153,0.4)',
                          color: isSelected ? '#022c22' : '#ecfdf5',
                          fontSize: '20px',
                          fontWeight: 700,
                          marginRight: '10px',
                          marginBottom: '8px',
                        }}
                      >
                        {clamp(lang.name, 20)}
                      </div>
                    );
                  })}
                  {remainingLangs > 0 && (
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        padding: '8px 16px',
                        borderRadius: '999px',
                        backgroundColor: 'rgba(30,41,59,0.9)',
                        border: '1.5px solid rgba(148,163,184,0.35)',
                        color: '#cbd5e1',
                        fontSize: '18px',
                        fontWeight: 700,
                        marginBottom: '8px',
                      }}
                    >
                      +{remainingLangs} more
                    </div>
                  )}
                </>
              ) : (
                <div
                  style={{
                    fontSize: '20px',
                    color: '#cbd5e1',
                    display: 'flex',
                  }}
                >
                  Tap to listen in your preferred language
                </div>
              )}
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'flex-end',
              paddingBottom: '6px',
            }}
          >
            <div style={{ fontSize: '22px', fontWeight: 800, color: '#f8fafc', display: 'flex' }}>
              VocNix
            </div>
            <div style={{ fontSize: '14px', color: '#94a3b8', display: 'flex' }}>
              No login required
            </div>
          </div>
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
    }
  );

  const pngBuffer = await imageResponse.arrayBuffer();
  return new Response(pngBuffer, {
    status: 200,
    headers: {
      'Content-Type': 'image/png',
      'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
    },
  });
}
