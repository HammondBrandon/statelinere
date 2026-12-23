import type { MlsProvider } from "../types";
import { SAMPLE_LISTINGS } from "../sample-data";
import { matchesSearch, sortListings } from "../filter";

/** Placeholder feed — active only while the real MLS feed is not configured. */
export const sampleProvider: MlsProvider = {
  source: "SAMPLE",
  label: "Sample listings",
  isConfigured: () => true,
  async search(params) {
    const all = sortListings(
      SAMPLE_LISTINGS.filter((l) => matchesSearch(l, params)),
      params.sort,
    );
    const page = Math.max(1, params.page ?? 1);
    const size = params.pageSize ?? all.length;
    return { listings: all.slice((page - 1) * size, page * size), total: all.length };
  },
  async getByMlsNumber(mlsNumber) {
    return SAMPLE_LISTINGS.find((l) => l.mlsNumber.toLowerCase() === mlsNumber.toLowerCase()) ?? null;
  },
};
