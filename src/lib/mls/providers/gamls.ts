/**
 * Georgia MLS (GAMLS) provider — LIVE when GAMLS_RETS_* env vars are set.
 *
 * Translates the shared `ListingSearch` into DMQL2, runs it through the RETS
 * client (../gamls/rets-client.ts), and maps raw GAMLS records into the
 * shared `Listing` shape.
 *
 * GAMLS IDX rules: every card and detail page must credit the listing
 * brokerage, so `listOffice` is filled whenever the feed provides it.
 */
import "server-only";
import type {
  Listing,
  ListingSearch,
  ListingStatus,
  MlsProvider,
  PropertyType,
  StateCode,
} from "../types";
import { matchesSearch } from "../filter";
import {
  type GamlsClass,
  type RetsRecord,
  SELECT_DETAIL,
  getBatchCoverPhotos,
  getListingPhotos,
  isGamlsConfigured,
  isGarbageAgentName,
  resolveAgent,
  searchProperty,
} from "../gamls/rets-client";
import { parseKeyword } from "../gamls/keyword";
import { serviceAreas } from "../../site";

/**
 * Stateline's GAMLS office code (ListOffice). Flags "Stateline Listing" badges,
 * the "Stateline listings only" filter, and managed rentals.
 * GAMLS_OFFICE_ID overrides it without a code change.
 */
const DEFAULT_OFFICE_ID = "SLRC01";
const OFFICE_ID = () => process.env.GAMLS_OFFICE_ID?.trim() || DEFAULT_OFFICE_ID;

/**
 * Rows pulled when a filter has to run in memory (townhome/condo inside the
 * RESI class, or a state filter the server rejects). Those searches paginate
 * over this batch instead of using server-side offsets.
 */
const MEMORY_BATCH = 200;

// ─── Search → DMQL2 ──────────────────────────────────────────────────────────

function classFor(p: ListingSearch): GamlsClass {
  if (p.transaction === "rent") return p.type === "Commercial" ? "COML" : "RLSE";
  switch (p.type) {
    case "Land":
      return "LAND";
    case "Farm & Ranch":
      return "FARM";
    case "Commercial":
      return "COMS";
    case "Multi-Family":
      return "RINC";
    default:
      return "RESI";
  }
}

/** Only digits survive into numeric DMQL clauses. */
const int = (n: number | undefined) => (n && Number.isFinite(n) && n > 0 ? Math.floor(n) : 0);

/**
 * Default search area, as on Journey: with no keyword, results stay inside
 * Stateline's market counties. Any keyword (city, ZIP, address, MLS#)
 * overrides the boundary automatically.
 */
const DEFAULT_COUNTIES = [...serviceAreas.GA.counties, ...serviceAreas.AL.counties];

function baseClauses(p: ListingSearch, officeId: string, lookup: boolean, hasKeyword: boolean): string[] {
  // Same status logic as Journey. MlsStatus takes lookup codes:
  // A=Active, N=New, U=Under Contract, B=Back On Market. A normal search shows
  // Active + New; an exact address / MLS# lookup also shows U and B.
  const c = [lookup ? "(MlsStatus=|A,N,U,B)" : "(MlsStatus=|A,N)"];
  const min = int(p.minPrice);
  const max = int(p.maxPrice);
  if (min && max) c.push(`(ListPrice=${min}-${max})`);
  else if (min) c.push(`(ListPrice=${min}+)`);
  else if (max) c.push(`(ListPrice=0-${max})`);
  if (int(p.beds)) c.push(`(BedroomsTotal=${int(p.beds)}+)`);
  // GAMLS has BathroomsFull (no total) — close enough for a "2+ baths" filter.
  if (int(p.baths)) c.push(`(BathroomsFull=${int(p.baths)}+)`);
  if (p.statelineOnly) c.push(`(ListOffice=${officeId})`);
  // Boundary only when there's no keyword and we're not already narrowed to our office.
  else if (!hasKeyword && DEFAULT_COUNTIES.length) c.push(`(CountyOrParish=|${DEFAULT_COUNTIES.join(",")})`);
  return c;
}

// ─── Record → Listing ────────────────────────────────────────────────────────

const pick = (r: RetsRecord, ...keys: string[]) => {
  for (const k of keys) if (r[k]?.trim()) return r[k].trim();
  return undefined;
};

const num = (v: string | undefined): number | null => {
  if (!v) return null;
  const n = parseFloat(v.replace(/[,$]/g, ""));
  return Number.isFinite(n) ? n : null;
};

const titleCase = (s: string) =>
  s.length > 3 && s === s.toUpperCase() ? s.toLowerCase().replace(/\b[a-z]/g, (m) => m.toUpperCase()) : s;

function toState(v: string | undefined): StateCode {
  return /^al/i.test(v ?? "") ? "AL" : "GA";
}

function toStatus(v: string | undefined, rent: boolean): ListingStatus {
  const s = (v ?? "").toLowerCase();
  if (s.includes("under contract") || s === "u" || s.includes("pending")) return "Under Contract";
  if (s.includes("sold") || s.includes("closed") || s === "s") return rent ? "Leased" : "Sold";
  if (s.includes("leased")) return "Leased";
  return "Active";
}

function toType(cls: GamlsClass, subType: string | undefined): PropertyType {
  switch (cls) {
    case "LAND":
      return "Land";
    case "FARM":
      return "Farm & Ranch";
    case "COMS":
    case "COML":
    case "BUSO":
      return "Commercial";
    case "RINC":
      return "Multi-Family";
  }
  const st = (subType ?? "").toLowerCase();
  if (st.includes("town")) return "Townhome";
  if (st.includes("condo")) return "Condo";
  if (st.includes("duplex") || st.includes("triplex") || st.includes("multi")) return "Multi-Family";
  return "Single Family";
}

function splitList(v: string | undefined): string[] {
  if (!v || /^none$/i.test(v)) return [];
  return v
    .split(/\s*,\s*/)
    .map((s) => s.trim())
    .filter((s) => s && !/^none$/i.test(s));
}

function toFeatures(r: RetsRecord): Listing["features"] {
  const groups: [string, string[]][] = [
    ["Interior", [...splitList(r.InteriorFeatures), ...splitList(r.LaundryFeatures)]],
    ["Exterior", [...splitList(r.ExteriorFeatures), ...splitList(r.PoolFeatures), ...splitList(r.WaterfrontFeatures)]],
    ["Heating & Cooling", [...splitList(r.Heating), ...splitList(r.Cooling)]],
    ["Parking", splitList(r.ParkingFeatures)],
    ["Construction", [...splitList(r.ArchitecturalStyle), ...splitList(r.FoundationDetails), ...splitList(r.Roof)]],
    ["Utilities", [...splitList(r.Utilities), ...splitList(r.Sewer), ...splitList(r.WaterSource)]],
    ["Community", splitList(r.CommunityFeatures)],
  ];
  const out = groups
    .filter(([, items]) => items.length)
    .map(([group, items]) => ({ group, items: [...new Set(items)] }));
  return out.length ? out : undefined;
}

/** Card photo goes through our redirect route so search results need no extra RETS calls. */
export const gamlsPhotoUrl = (mlsNumber: string, n = 0) =>
  `/api/mls/gamls/${encodeURIComponent(mlsNumber)}/photo?n=${n}`;

function recordToListing(r: RetsRecord, cls: GamlsClass): Listing | null {
  const mlsNumber = pick(r, "ListingId");
  if (!mlsNumber) return null;
  const rent = cls === "RLSE" || cls === "COML";
  const officeId = OFFICE_ID();
  const listOfficeCode = pick(r, "ListOffice");
  const isOurs = Boolean(officeId && listOfficeCode && listOfficeCode.toUpperCase() === officeId.toUpperCase());

  const full = num(r.BathroomsFull) ?? 0;
  const half = num(r.BathroomsHalf) ?? 0;
  const baths = full + half * 0.5;

  const street = [r.StreetNumber, r.StreetDirPrefix, r.StreetName, r.StreetSuffix]
    .map((s) => s?.trim())
    .filter(Boolean)
    .join(" ");

  const listDate = pick(r, "ListingContractDate");
  const dom =
    num(r.DaysOnMarket) ??
    (listDate ? Math.max(0, Math.round((Date.now() - Date.parse(listDate)) / 86_400_000)) : null);

  return {
    id: `gamls-${mlsNumber}`.toLowerCase(),
    mlsNumber,
    source: "GAMLS",
    status: toStatus(pick(r, "MlsStatus", "StandardStatus"), rent),
    transaction: rent ? "rent" : "sale",
    propertyType: toType(cls, r.PropertySubType),
    price: num(r.ListPrice) ?? 0,
    address: {
      street: titleCase(street),
      unit: pick(r, "UnitNumber"),
      city: titleCase(pick(r, "City") ?? ""),
      state: toState(r.StateOrProvince),
      zip: (pick(r, "PostalCode") ?? "").slice(0, 5),
      county: pick(r, "CountyOrParish"),
    },
    beds: num(r.BedroomsTotal),
    baths: baths > 0 ? baths : null,
    sqft: num(pick(r, "AboveGradeFinishedArea", "LivingArea")),
    lotAcres: num(r.LotSizeAcres),
    yearBuilt: num(r.YearBuilt),
    garage: num(r.ParkingTotal),
    photos: [gamlsPhotoUrl(mlsNumber)],
    remarks: pick(r, "PublicRemarks"),
    features: toFeatures(r),
    lat: num(r.Latitude) ?? undefined,
    lng: num(r.Longitude) ?? undefined,
    daysOnMarket: Number.isFinite(dom) ? dom : null,
    hoaFee: num(r.AssociationFee),
    taxAnnual: num(r.TaxAnnualAmount),
    subdivision: pick(r, "SubdivisionName"),
    listOffice: pick(r, "ListOfficeName"),
    isStatelineListing: isOurs,
    isManagedRental: isOurs && rent,
    modifiedAt: pick(r, "ModificationTimestamp"),
  };
}

// ─── Provider ────────────────────────────────────────────────────────────────

/** Classes searched (in order) when opening a listing by MLS number. */
const LOOKUP_CLASSES: GamlsClass[] = ["RESI", "RLSE", "LAND", "FARM", "RINC", "COMS", "COML"];

export const gamlsProvider: MlsProvider = {
  source: "GAMLS",
  label: "Georgia MLS",
  isConfigured: isGamlsConfigured,

  /**
   * Server-side pagination, as on Journey: each page is one RETS query with
   * Limit = pageSize and Offset = (page - 1) * pageSize + 1, and the total
   * comes from the server's COUNT. Only the current page's cover photos are
   * looked up.
   */
  async search(params) {
    const officeId = OFFICE_ID();
    if (params.statelineOnly && !officeId) return { listings: [], total: 0 };

    const page = Math.max(1, params.page ?? 1);
    const pageSize = Math.max(1, params.pageSize ?? 24);
    const start = (page - 1) * pageSize;
    const keyword = params.q?.trim() ? parseKeyword(params.q) : null;
    const lookup = Boolean(keyword?.lookup);
    // Input that sanitizes to nothing (e.g. only symbols) matches nothing, as on Journey.
    if (keyword && !keyword.candidates.length) return { listings: [], total: 0 };

    // An address or MLS# with no type chosen: check each class until one has it.
    const classes: GamlsClass[] =
      lookup && !params.type
        ? params.transaction === "rent"
          ? ["RLSE", "COML"]
          : ["RESI", "LAND", "COMS", "RINC", "FARM"]
        : [classFor(params)];

    // Townhome vs. condo live inside RESI under PropertySubType values that
    // vary; filter those in memory over a larger batch.
    const subTypeFilter = params.type === "Townhome" || params.type === "Condo";
    const base = baseClauses(params, officeId, lookup, Boolean(keyword));
    // An address / MLS# names one property: don't let the GA/AL toggle hide it.
    const stateClause = params.state && !lookup ? `(StateOrProvince=${params.state})` : undefined;

    // A typed keyword can mean a ZIP, MLS#, address, city, county or street.
    // Try each interpretation (most specific first) until one finds something.
    const keywordClauses: (string | undefined)[] = keyword?.candidates.length ? keyword.candidates : [undefined];

    const run = async (cls: GamlsClass, kw: string | undefined, withState: boolean, memory: boolean, from = start, size = pageSize) => {
      const query = [...base, withState ? stateClause : undefined, kw].filter(Boolean).join(",");
      const { records, totalCount } = await searchProperty({
        cls,
        query,
        limit: memory ? MEMORY_BATCH : size,
        offset: memory ? 1 : from + 1,
      });
      let listings = records.map((r) => recordToListing(r, cls)).filter((l): l is Listing => l !== null);
      if (!memory) return { listings, total: totalCount };
      const inMemory: ListingSearch = { state: lookup ? undefined : params.state, type: params.type };
      listings = listings.filter((l) => matchesSearch(l, inMemory));
      return { listings: listings.slice(from, from + size), total: listings.length };
    };

    let lastError: unknown;
    let anyOk = false;
    for (const cls of classes) {
      for (const kw of keywordClauses) {
        try {
          let result: { listings: Listing[]; total: number };
          let withState = Boolean(stateClause);
          let memory = subTypeFilter;
          try {
            result = await run(cls, kw, withState, memory);
          } catch (err) {
            // State filter rejected by the server: fall back to filtering in memory.
            if (!stateClause) throw err;
            console.warn("[gamls] StateOrProvince filter rejected; filtering in memory.", err);
            withState = false;
            memory = true;
            result = await run(cls, kw, withState, memory);
          }
          anyOk = true;
          if (!result.listings.length) {
            // Past the end of a keyword interpretation that does have matches:
            // report its real total instead of falling through to the next one.
            if (start > 0) {
              const head = await run(cls, kw, withState, memory, 0, 1);
              if (head.total > 0) return { listings: [], total: head.total };
            }
            continue;
          }

          // Resolve this page's cover photos up front (cached 5 min). Cards
          // without one keep the redirect-route URL as a fallback.
          const covers = await getBatchCoverPhotos(result.listings.map((l) => l.mlsNumber));
          result.listings = result.listings.map((l) => {
            const cover = covers.get(l.mlsNumber);
            return cover ? { ...l, photos: [cover] } : l;
          });
          return result;
        } catch (err) {
          lastError = err;
          console.warn(`[gamls] search failed (class ${cls}, keyword ${kw ?? "none"})`, err);
        }
      }
    }
    if (!anyOk && lastError) throw lastError;
    return { listings: [], total: 0 };
  },

  async getByMlsNumber(mlsNumber) {
    if (!/^[A-Za-z0-9]{4,15}$/.test(mlsNumber)) return null;

    for (const cls of LOOKUP_CLASSES) {
      const { records } = await searchProperty({
        cls,
        query: `(ListingId=${mlsNumber})`,
        select: SELECT_DETAIL,
        limit: 1,
      });
      const listing = records[0] && recordToListing(records[0], cls);
      if (!listing) continue;

      const agentCode = pick(records[0], "ListAgent");
      const showingName = records[0].ShowingContactName;
      const [photos, agent] = await Promise.all([
        getListingPhotos(mlsNumber),
        resolveAgent(agentCode),
      ]);

      const agentName = agent?.name ?? (isGarbageAgentName(showingName) ? undefined : showingName);
      return {
        ...listing,
        photos: photos.length ? photos.map((p) => p.url) : listing.photos,
        listOffice: agent?.officeName ?? listing.listOffice,
        listAgent: agentName
          ? {
              name: titleCase(agentName),
              phone: pick(records[0], "AttributionContact", "AttributionContactPhone", "ShowingContactPhone"),
              office: agent?.officeName ?? listing.listOffice,
            }
          : undefined,
      };
    }
    return null;
  },
};
