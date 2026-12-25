import { NextResponse, type NextRequest } from "next/server";
import sharp from "sharp";
import { GAMLS_IMAGE_WIDTHS, gamlsOriginalUrl } from "@/lib/mls/gamls/image";

export const maxDuration = 30;

const MAX_BYTES = 30 * 1024 * 1024;

/**
 * Resizes a GAMLS listing photo to WebP. Only GAMLS photo paths and a fixed set
 * of widths are accepted. Photo file names change when the photo does, so the
 * result can be cached for good.
 */
export async function GET(req: NextRequest) {
  const original = gamlsOriginalUrl(req.nextUrl.searchParams.get("p"));
  const width = Number(req.nextUrl.searchParams.get("w"));
  if (!original || !(GAMLS_IMAGE_WIDTHS as readonly number[]).includes(width)) {
    return new NextResponse("Bad request", { status: 400 });
  }

  try {
    const res = await fetch(original, {
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(15_000),
    });
    if (res.status === 404) {
      return new NextResponse("Not found", {
        status: 404,
        headers: { "Cache-Control": "public, max-age=300, s-maxage=3600" },
      });
    }
    if (!res.ok) throw new Error(`GAMLS CDN returned ${res.status}`);
    if (Number(res.headers.get("content-length") ?? 0) > MAX_BYTES) throw new Error("photo too large");

    const image = await sharp(await res.arrayBuffer())
      .rotate()
      .resize({ width, withoutEnlargement: true })
      .webp({ quality: 72 })
      .toBuffer();

    return new NextResponse(new Uint8Array(image), {
      headers: {
        "Content-Type": "image/webp",
        "Cache-Control": "public, max-age=2592000, s-maxage=31536000, immutable",
      },
    });
  } catch (err) {
    // Show the full-size original rather than a broken image.
    console.error("[gamls] photo resize failed", err);
    return NextResponse.redirect(original, { status: 302, headers: { "Cache-Control": "no-store" } });
  }
}
