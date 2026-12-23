/**
 * Single entry point for listing data.
 *
 * Pages call searchListings / getListing / getFeaturedListings and never talk
 * to the feed directly. Georgia MLS (GAMLS) is the live feed; until it is
 * configured, sample data is used.
 */
import { cache } from "react";
import { unstable_cache } from "next/cache";
import type {
  Listing,
  ListingSearch,
  ListingSearchResult,
  MlsProvider,
  MlsSource,
} from "./types";
import { gamlsProvider } from "./providers/gamls";
import { sampleProvider } from "./providers/sample";

export * from "./types";

function activeProvider(): MlsProvider {
  return gamlsProvider.isConfigured() ? gamlsProvider : sampleProvider;
}

/**
 * The feed paginates server-side, so a page costs one query no matter how
 * deep the visitor goes.
 */
export async function searchListings(params: ListingSearch): Promise<ListingSearchResult> {
  const p = activeProvider();
  const page = Math.max(1, params.page ?? 1);
  const pageSize = params.pageSize ?? 24;
  const isSample = p === sampleProvider;
  try {
    const { listings, total } = await p.search({ ...params, page, pageSize });
    return {
      // RETS has no ORDER BY, so live results keep the feed's order (the
      // sort control only shows on sample data).
      listings,
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
      sources: [p.source],
      isSample,
    };
  } catch (err) {
    console.error(`[mls] ${p.source} search failed`, err);
    return { listings: [], total: 0, page, pageSize, totalPages: 1, sources: [p.source], isSample };
  }
}

/** MLS feeds behind a set of listings (sample data excluded) — drives IDX disclaimers. */
export function liveSources(listings: Listing[]): MlsSource[] {
  return [...new Set(listings.map((l) => l.source))].filter((s) => s !== "SAMPLE");
}

/**
 * id format: `${source}-${mlsNumber}` e.g. "gamls-10234567".
 * Wrapped in React cache() so generateMetadata and the page share one lookup.
 */
export const getListing = cache(async function getListing(id: string): Promise<Listing | null> {
  const dash = id.indexOf("-");
  if (dash < 1) return null;
  const source = id.slice(0, dash).toUpperCase();
  const mlsNumber = id.slice(dash + 1);
  const provider = activeProvider();
  if (provider.source !== source) return null;
  try {
    return await provider.getByMlsNumber(mlsNumber);
  } catch (err) {
    console.error(`[mls] ${source} lookup failed`, err);
    return null;
  }
});

/**
 * Stateline's own listings first, topped up with the newest from the feeds.
 * On live feeds "ours" is a separate office-filtered query, since the
 * brokerage's listings won't reliably appear in the first page of a market-wide search.
 */
async function oursFirst(base: ListingSearch, limit: number): Promise<Listing[]> {
  const [ours, all] = await Promise.all([
    searchListings({ ...base, statelineOnly: true, pageSize: limit }),
    searchListings({ ...base, pageSize: Math.max(limit * 2, 12) }),
  ]);
  const live = (l: Listing) => l.status === "Active" || l.status === "Coming Soon";
  const picked = ours.listings.filter(live);
  const ids = new Set(picked.map((l) => l.id));
  for (const l of all.listings) {
    if (picked.length >= limit) break;
    if (live(l) && !ids.has(l.id)) picked.push(l);
  }
  return picked.slice(0, limit);
}

/**
 * Homepage grid: Stateline's own active sale listings first, then newest.
 * Cached for 5 minutes across visitors (as Journey's featured listings are),
 * so homepage traffic doesn't turn into MLS queries.
 */
export const getFeaturedListings = unstable_cache(
  (limit: number = 6) => oursFirst({ transaction: "sale" }, limit),
  ["mls-featured-listings"],
  { revalidate: 300 },
);

export async function getSimilarListings(listing: Listing, limit = 3): Promise<Listing[]> {
  const { listings } = await searchListings({
    transaction: listing.transaction,
    state: listing.address.state,
    pageSize: limit + 1,
  });
  return listings.filter((l) => l.id !== listing.id).slice(0, limit);
}

export function formatPrice(l: Pick<Listing, "price" | "transaction">): string {
  const s = l.price.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });
  return l.transaction === "rent" ? `${s}/mo` : s;
}

export function formatAddressLine2(l: Listing): string {
  return `${l.address.city}, ${l.address.state} ${l.address.zip}`;
}
