"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";

const REDUCED = "(prefers-reduced-motion: reduce)";
function subscribeMotion(cb: () => void) {
  const mq = window.matchMedia(REDUCED);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}
const allowsMotion = () => !window.matchMedia(REDUCED).matches;

/**
 * Full-bleed Vimeo background video for the homepage hero.
 *
 * The poster photo (rendered by the parent) stays visible until Vimeo reports
 * the video is actually playing, then the video fades in over it. Visitors who
 * prefer reduced motion never load the video.
 *
 * The iframe is sized like `object-fit: cover` for a 16:9 source so it always
 * fills the hero without letterboxing.
 */
const VIMEO_ID = "1252734138";
const VIMEO_HASH = "8a3a267a9b"; // unlisted-video privacy hash

const src =
  `https://player.vimeo.com/video/${VIMEO_ID}?h=${VIMEO_HASH}` +
  "&background=1&autoplay=1&loop=1&muted=1&autopause=0&playsinline=1&dnt=1";

export default function HeroVideo() {
  const ref = useRef<HTMLIFrameElement>(null);
  // Client-only (false during SSR), so reduced-motion visitors skip the download.
  const enabled = useSyncExternalStore(subscribeMotion, allowsMotion, () => false);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== "https://player.vimeo.com" || e.source !== ref.current?.contentWindow) return;
      let data: { event?: string };
      try {
        data = typeof e.data === "string" ? JSON.parse(e.data) : e.data;
      } catch {
        return;
      }
      if (data?.event === "ready") {
        ref.current?.contentWindow?.postMessage(
          JSON.stringify({ method: "addEventListener", value: "play" }),
          "https://player.vimeo.com",
        );
      }
      if (data?.event === "play") setPlaying(true);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [enabled]);

  if (!enabled) return null;

  return (
    <div
      aria-hidden
      className={`pointer-events-none absolute inset-0 -z-10 overflow-hidden [container-type:size] transition-opacity duration-1000 ${playing ? "opacity-100" : "opacity-0"}`}
    >
      <iframe
        ref={ref}
        src={src}
        title="Stateline Realty Co. background video"
        tabIndex={-1}
        allow="autoplay; fullscreen; picture-in-picture"
        className="absolute left-1/2 top-1/2 h-[max(100cqh,56.25cqw)] w-[max(100cqw,177.78cqh)] -translate-x-1/2 -translate-y-1/2 border-0"
      />
    </div>
  );
}
