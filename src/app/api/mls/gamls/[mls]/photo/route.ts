import { NextResponse, type NextRequest } from "next/server";
import { getListingPhotos, isGamlsConfigured } from "@/lib/mls/gamls/rets-client";

/**
 * Listing photo redirect for search-result cards.
 *
 * Cards render before we know a listing's photo URLs (fetching Media for every
 * row would cost one RETS query per card). The card points here; we look up
 * the photo list (cached for 5 min) and 302 to the public GAMLS CDN image.
 * Listings with no photos get the placeholder image.
 */
export async function GET(req: NextRequest, ctx: RouteContext<"/api/mls/gamls/[mls]/photo">) {
  const { mls } = await ctx.params;
  const placeholder = new URL("/images/listing-placeholder.svg", req.url);

  if (!isGamlsConfigured() || !/^[A-Za-z0-9]{4,15}$/.test(mls)) {
    return NextResponse.redirect(placeholder, 302);
  }

  const n = Math.max(0, parseInt(req.nextUrl.searchParams.get("n") ?? "0", 10) || 0);
  const photos = await getListingPhotos(mls);
  const photo = photos[Math.min(n, photos.length - 1)];

  return NextResponse.redirect(photo ? photo.url : placeholder, {
    status: 302,
    headers: {
      "Cache-Control": photo
        ? "public, s-maxage=3600, stale-while-revalidate=600"
        : "public, s-maxage=300",
    },
  });
}
