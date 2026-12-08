/**
 * Single entry point for listing data.
 *
 * Pages call searchListings / getListing / getFeaturedListings and never talk
 * to a feed directly. Configured feeds (GAMLS, Alabama MLS) are queried in
 * parallel and merged; if neither is configured yet, sample data is used.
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
import { alabamaProvider } from "./providers/alabama";
import { sampleProvider } from "./providers/sample";
import { dedupeAcrossFeeds, sortListings } from "./filter";

export * from "./types";

const LIVE_PROVIDERS: MlsProvider[] = [gamlsProvider, alabamaProvider];

/** Deepest row reachable when results from several feeds are merged. */
const MAX_MERGE_ROWS = 480;

function activeProviders(): MlsProvider[] {
  const live = LIVE_PROVIDERS.filter((p) => p.isConfigured());
  return live.length ? live : [sampleProvider];
}

export function providerLabel(source: MlsSource): string {
  return [...LIVE_PROVIDERS, sampleProvider].find((p) => p.source === source)?.label ?? source;
}

export async function searchListings(params: ListingSearch): Promise<ListingSearchResult> {
  const providers = activeProviders();
  const page = Math.max(1, params.page ?? 1);
  const pageSize = params.pageSize ?? 24;
  const isSample = providers[0] === sampleProvider;

  // One feed (GAMLS today): the feed paginates server-side, so a page costs
  // one query no matter how deep the visitor goes.
  if (providers.length === 1) {
    const [p] = providers;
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

  // Several feeds (once Alabama is live): ask each for the rows up to this
  // page, merge, drop cross-listed duplicates, and slice. Bounded so deep
  // pages don't pull huge batches.
  const want = Math.min(page * pageSize, MAX_MERGE_ROWS);
  const settled = await Promise.allSettled(
    providers.map((p) => p.search({ ...params, page: 1, pageSize: want })),
  );

  const merged: Listing[] = [];
  let total = 0;
  const sources: MlsSource[] = [];
  settled.forEach((r, i) => {
    if (r.status === "fulfilled") {
      merged.push(...r.value.listings);
      total += r.value.total;
      sources.push(providers[i].source);
    } else {
      console.error(`[mls] ${providers[i].source} search failed`, r.reason);
    }
  });

  const unique = sortListings(dedupeAcrossFeeds(merged), params.sort);
  total = Math.max(unique.length, total - (merged.length - unique.length));
  const totalPages = Math.max(1, Math.ceil(Math.min(total, MAX_MERGE_ROWS) / pageSize));
  const start = (page - 1) * pageSize;

  return {
    listings: unique.slice(start, start + pageSize),
    total,
    page,
    pageSize,
    totalPages,
    sources,
    isSample: false,
  };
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
  const provider = activeProviders().find((p) => p.source === source);
  if (!provider) return null;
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

/** Rentals Stateline manages first, then others. Cached 5 minutes. */
export const getRentals = unstable_cache(
  (limit: number = 6) => oursFirst({ transaction: "rent" }, limit),
  ["mls-rentals"],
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
