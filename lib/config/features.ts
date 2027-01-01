const TRUTHY_ENV_VALUES = new Set(['1', 'true', 'yes', 'on']);

/**
 * Feature flag for experimental offline Live Transcript (TinyASR WASM) on the Audience page.
 * Defaults to `false` (disabled) unless explicitly enabled via environment variables.
 *
 * Supports either:
 * - `NEXT_PUBLIC_ENABLE_LIVE_TRANSCRIPT=true` (standard Next.js public env var)
 * - `ENABLE_LIVE_TRANSCRIPT=true` (evaluated dynamically on the server per request)
 */
export function isLiveTranscriptEnabled(): boolean {
  const raw =
    process.env.ENABLE_LIVE_TRANSCRIPT ??
    process.env.NEXT_PUBLIC_ENABLE_LIVE_TRANSCRIPT ??
    '';
  return TRUTHY_ENV_VALUES.has(raw.trim().toLowerCase());
}
