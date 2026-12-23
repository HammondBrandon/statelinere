"use client";

import { useEffect, useRef, useState } from "react";
import { site } from "@/lib/site";

const ORIGIN = "https://widgets.ratemyagent.com";
const FRAME_ID = "ratemyagent-reviews";
const PREFIX = "[iFrameSizer]";

/** Used until the widget reports its real height. */
const FALLBACK_HEIGHT = 460;

/**
 * Settings the widget's iframe-resizer (v3) expects, in its fixed order: id,
 * bodyMarginV1, sizeWidth, log, interval, publicMethods, autoResize, bodyMargin,
 * heightCalc, background, padding, tolerance, inPageLinks, resizeFrom.
 */
const INIT = `${PREFIX}${FRAME_ID}:8:false:false:32:true:true:null:documentElementOffset:null:null:0:false:parent`;

/**
 * Stateline's live reviews from RateMyAgent (same widget as the old site).
 *
 * RateMyAgent's script only creates this iframe and resizes it, so we do that
 * here instead of running third-party code on our page. New reviews show up on
 * their own; the widget's look is set in the RateMyAgent account.
 */
export default function ClientReviews() {
  const frame = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(FALLBACK_HEIGHT);

  useEffect(() => {
    const el = frame.current;
    if (!el) return;

    const init = () => el.contentWindow?.postMessage(INIT, ORIGIN);
    function onMessage(e: MessageEvent) {
      if (e.origin !== ORIGIN || e.source !== el?.contentWindow || typeof e.data !== "string") return;
      // "[iFrameSizer]<id>:<height>:<width>:<event>"
      if (!e.data.startsWith(`${PREFIX}${FRAME_ID}:`)) return;
      const h = Number(e.data.slice(PREFIX.length).split(":")[1]);
      if (h > 0) setHeight(Math.ceil(h));
    }

    // Listen first, then load, so no height message is missed.
    window.addEventListener("message", onMessage);
    el.addEventListener("load", init);
    el.src = `${ORIGIN}/${site.rateMyAgent.widgetId}`;
    return () => {
      window.removeEventListener("message", onMessage);
      el.removeEventListener("load", init);
    };
  }, []);

  return (
    <div>
      <iframe
        ref={frame}
        id={FRAME_ID}
        title="Client reviews of Stateline Realty Co. on RateMyAgent"
        scrolling="no"
        className="block w-full border-0"
        style={{ height }}
      />
      <p className="mt-6 text-center text-sm">
        <a
          href={site.rateMyAgent.profile}
          target="_blank"
          rel="noopener noreferrer"
          className="font-semibold text-teal-deep underline underline-offset-4"
        >
          Read all of our reviews on RateMyAgent
        </a>
      </p>
    </div>
  );
}
