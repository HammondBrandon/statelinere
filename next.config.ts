import type { NextConfig } from "next";

const SITE = "https://www.statelinerealtyco.com";

/** Old statelinerentals.net address (with or without www) → page on this site. */
const rentalsRedirects: [string, string][] = [
  ["/available-rentals", "/rentals"],
  ["/contact", "/contact"],
  // Home, testimonials, and anything else on the old domain
  ["/:path*", "/property-management"],
];

const nextConfig: NextConfig = {
  poweredByHeader: false,

  async redirects() {
    return [
      // Domain rules go first: both old sites had a /home page.
      ...rentalsRedirects.map(([source, path]) => ({
        source,
        has: [{ type: "host" as const, value: "(?:www\\.)?statelinerentals\\.net" }],
        destination: `${SITE}${path}`,
        permanent: true,
      })),
      // Old statelinerealtyco.com (Google Sites) pages
      { source: "/home", destination: "/", permanent: true },
      { source: "/listings", destination: "/properties", permanent: true },
      { source: "/agents", destination: "/about", permanent: true },
    ];
  },

  images: {
    formats: ["image/avif", "image/webp"],
    minimumCacheTTL: 60 * 60 * 24 * 30,
    qualities: [75, 85],
    remotePatterns: [
      // Placeholder photography (Unsplash license). Replace with client
      // photography + MLS photo hosts once the feeds are approved.
      // Query strings allowed so we can request pre-sized originals (?w=).
      { protocol: "https", hostname: "images.unsplash.com", pathname: "/photo-**" },
      // Georgia MLS listing photos (public CDN returned by the RETS Media resource).
      { protocol: "https", hostname: "gamls-assets.cdn-connectmls.com" },
    ],
  },
};

export default nextConfig;
