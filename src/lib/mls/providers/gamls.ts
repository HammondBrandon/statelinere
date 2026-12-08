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
  getListingPhotos,
  isGamlsConfigured,
  isGarbageAgentName,
  resolveAgent,
  searchProperty,
} from "../gamls/rets-client";
import { parseKeyword } from "../gamls/keyword";

/**
 * Stateline's GAMLS office code (ListOffice). Flags "Stateline Listing" badges,
 * the "Stateline listings only" filter, and managed rentals.
 * GAMLS_OFFICE_ID overrides it without a code change.
 */
const DEFAULT_OFFICE_ID = "SLRC01";
const OFFICE_ID = () => process.env.GAMLS_OFFICE_ID?.trim() || DEFAULT_OFFICE_ID;

/** Hard cap on rows pulled per query, to stay friendly with the server. */
const MAX_ROWS = 200;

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

function baseClauses(p: ListingSearch, officeId: string): string[] {
  // MlsStatus takes lookup codes: A=Active, N=New, B=Back On Market, U=Under Contract.
  const c = ["(MlsStatus=|A,N,B)"];
  const min = int(p.minPrice);
  const max = int(p.maxPrice);
  if (min && max) c.push(`(ListPrice=${min}-${max})`);
  else if (min) c.push(`(ListPrice=${min}+)`);
  else if (max) c.push(`(ListPrice=0-${max})`);
  if (int(p.beds)) c.push(`(BedroomsTotal=${int(p.beds)}+)`);
  // GAMLS has BathroomsFull (no total) — close enough for a "2+ baths" filter.
  if (int(p.baths)) c.push(`(BathroomsFull=${int(p.baths)}+)`);
  if (p.statelineOnly) c.push(`(ListOffice=${officeId})`);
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

  async search(params) {
    const officeId = OFFICE_ID();
    if (params.statelineOnly && !officeId) return { listings: [], total: 0 };

    const cls = classFor(params);
    const limit = Math.min(MAX_ROWS, Math.max(1, (params.page ?? 1) * (params.pageSize ?? 12)));
    const base = baseClauses(params, officeId);

    // A typed keyword can mean a ZIP, MLS#, address, city, county or street.
    // Try each interpretation (most specific first) until one finds something.
    const parsed = params.q?.trim() ? parseKeyword(params.q).candidates : [];
    const keywordClauses: (string | undefined)[] = parsed.length ? parsed : [undefined];

    let lastError: unknown;
    let anyOk = false;
    for (const kw of keywordClauses) {
      try {
        const { records, totalCount } = await searchProperty({
          cls,
          query: [...base, kw].filter(Boolean).join(","),
          limit,
        });
        anyOk = true;
        if (!records.length && kw !== keywordClauses.at(-1)) continue;

        // Fine-grain filters the DMQL can't express reliably (state, townhome vs.
        // condo inside RESI) run in memory on the mapped rows.
        const rest: ListingSearch = { ...params, q: undefined, statelineOnly: undefined };
        const listings = records
          .map((r) => recordToListing(r, cls))
          .filter((l): l is Listing => l !== null && matchesSearch(l, rest));
        const filteredOut = records.length - listings.length;
        return { listings, total: Math.max(listings.length, totalCount - filteredOut) };
      } catch (err) {
        lastError = err;
        console.warn(`[gamls] keyword candidate failed: ${kw}`, err);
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
