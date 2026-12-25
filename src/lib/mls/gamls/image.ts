/**
 * Resized GAMLS listing photos.
 *
 * GAMLS only gives us full-size originals (up to 11 MB). There are far too many
 * of them for Vercel's Image Optimization allowance, so they go through our own
 * resizer at /api/mls/gamls/image, whose output the CDN caches.
 */
export const GAMLS_IMAGE_HOST = "gamls-assets.cdn-connectmls.com";
export const GAMLS_IMAGE_WIDTHS = [640, 828, 1200, 2048] as const;

const ORIGIN = `https://${GAMLS_IMAGE_HOST}`;

export const isGamlsImage = (src: string) => src.startsWith(`${ORIGIN}/pics/`);

/** Address of a resized copy. Widths snap up to the few sizes we generate. */
export function gamlsImageUrl(src: string, width: number): string {
  const w = GAMLS_IMAGE_WIDTHS.find((x) => x >= width) ?? GAMLS_IMAGE_WIDTHS[GAMLS_IMAGE_WIDTHS.length - 1];
  return `/api/mls/gamls/image?p=${encodeURIComponent(src.slice(ORIGIN.length))}&w=${w}`;
}

/** Original photo URL for a requested path, or null unless it is a GAMLS photo. */
export function gamlsOriginalUrl(path: string | null): string | null {
  if (!path?.startsWith("/pics/")) return null;
  const url = URL.parse(path, ORIGIN);
  return url && url.origin === ORIGIN && url.pathname.startsWith("/pics/") ? url.href : null;
}
