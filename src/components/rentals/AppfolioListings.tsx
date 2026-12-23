"use client";

import { useEffect, useRef, useState } from "react";
import { site } from "@/lib/site";

const FRAME_ID = "appfolio-rentals";
const ORIGIN = `https://${site.appfolioHost}`;

/** Used until AppFolio reports its real height (and if it never does, the frame scrolls). */
const FALLBACK_HEIGHT = 900;

/**
 * Stateline Property Management's live vacancies, straight from AppFolio.
 *
 * Loads the same hosted page as AppFolio's own listing.js widget (used on
 * statelinerentals.net). That script relies on document.write, which doesn't
 * work in React, so the iframe is built here with the same parameters.
 * Passing iframe_id makes AppFolio post its content height, so the list grows
 * with the page instead of scrolling inside a fixed box.
 */
export default function AppfolioListings() {
  const frame = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(FALLBACK_HEIGHT);

  useEffect(() => {
    const el = frame.current;
    if (!el) return;

    function onMessage(e: MessageEvent) {
      if (e.origin !== ORIGIN || e.source !== el?.contentWindow || typeof e.data !== "string") return;
      try {
        const msg = JSON.parse(e.data) as { eventType?: string; data?: unknown };
        if (msg.eventType === "new_height" && typeof msg.data === "number" && msg.data > 0) {
          setHeight(Math.ceil(msg.data) + 10);
        } else if (msg.eventType === "scrollToTop") {
          el.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      } catch {
        // Not a message from the listings widget.
      }
    }

    // Listen first, then load, so the first height message is never missed.
    window.addEventListener("message", onMessage);
    const params = new URLSearchParams({
      theme_color: "#0097b2",
      "filters[order_by]": "date_posted",
      iframe_id: FRAME_ID,
    });
    el.src = `${ORIGIN}/listings?${params}`;
    return () => window.removeEventListener("message", onMessage);
  }, []);

  return (
    <div>
      <div className="overflow-hidden rounded-3xl bg-white p-2 shadow-soft ring-1 ring-line/60 sm:p-4">
        <iframe
          ref={frame}
          id={FRAME_ID}
          title="Available rentals from Stateline Property Management"
          className="block w-full scroll-mt-28 border-0"
          style={{ height }}
        />
      </div>
      <p className="mt-4 text-center text-sm text-ink-muted">
        Trouble seeing the list?{" "}
        <a href={`${ORIGIN}/listings`} target="_blank" rel="noopener noreferrer" className="font-semibold text-teal-deep underline underline-offset-4">
          Open available rentals in a new tab
        </a>
      </p>
    </div>
  );
}
