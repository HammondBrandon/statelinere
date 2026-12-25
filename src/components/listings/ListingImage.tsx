"use client";

import Image, { type ImageProps } from "next/image";
import { gamlsImageUrl, isGamlsImage } from "@/lib/mls/gamls/image";

const gamlsLoader = ({ src, width }: { src: string; width: number }) => gamlsImageUrl(src, width);

/** next/image for listing photos. GAMLS photos use our own resizer, not Vercel's (see lib/mls/gamls/image). */
export default function ListingImage({ src, alt, ...props }: Omit<ImageProps, "src"> & { src: string }) {
  return <Image src={src} alt={alt} loader={isGamlsImage(src) ? gamlsLoader : undefined} {...props} />;
}
