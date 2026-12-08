/**
 * Georgia MLS (GAMLS) RETS client.
 * ────────────────────────────────
 * Ported from the Journey Realty project. Talks to the GAMLS
 * dynaConnections/ConnectMLS RETS 1.7.2 server with native fetch + Node
 * crypto (Digest auth), so there are no third-party RETS dependencies.
 *
 * This module only speaks RETS and returns raw records. Mapping into the
 * shared `Listing` shape lives in ../providers/gamls.ts.
 *
 * Server: https://gamls-rets.connectmls.com · COMPACT-DECODED format
 */
import "server-only";
import crypto from "node:crypto";

// ─── Config ──────────────────────────────────────────────────────────────────

export function isGamlsConfigured(): boolean {
  return Boolean(
    process.env.GAMLS_RETS_LOGIN_URL &&
      process.env.GAMLS_RETS_USERNAME &&
      process.env.GAMLS_RETS_PASSWORD,
  );
}

function getConfig() {
  const loginUrl = process.env.GAMLS_RETS_LOGIN_URL;
  const username = process.env.GAMLS_RETS_USERNAME;
  const password = process.env.GAMLS_RETS_PASSWORD;
  if (!loginUrl || !username || !password) {
    throw new Error(
      "Missing GAMLS credentials. Set GAMLS_RETS_LOGIN_URL, GAMLS_RETS_USERNAME and GAMLS_RETS_PASSWORD in .env.local",
    );
  }
  return {
    loginUrl,
    username,
    password,
    userAgent: process.env.GAMLS_RETS_USER_AGENT || "StatelineRealty/1.0",
  };
}

/** Property classes on the GAMLS server. */
export type GamlsClass =
  | "RESI" // Residential
  | "RLSE" // Residential Lease
  | "RINC" // Residential Income (multi-family)
  | "MOBI" // Mobile Home
  | "LAND" // Land
  | "FARM" // Farms
  | "COMS" // Commercial Sale
  | "COML" // Commercial Lease
  | "BUSO"; // Business

export type RetsRecord = Record<string, string>;

// ─── Digest auth ─────────────────────────────────────────────────────────────

const md5 = (s: string) => crypto.createHash("md5").update(s).digest("hex");

interface DigestChallenge {
  realm: string;
  nonce: string;
  qop?: string;
  opaque?: string;
}

function parseDigestChallenge(header: string): DigestChallenge {
  const get = (key: string) => header.match(new RegExp(`${key}="([^"]+)"`))?.[1] ?? "";
  // qop may be quoted ("auth") or bare (auth), possibly a list ("auth,auth-int").
  const qopRaw = header.match(/qop="?([^",\s]+)/)?.[1];
  return {
    realm: get("realm"),
    nonce: get("nonce"),
    qop: qopRaw,
    opaque: get("opaque") || undefined,
  };
}

function buildDigestHeader(
  username: string,
  password: string,
  method: string,
  uriPath: string,
  { realm, nonce, qop, opaque }: DigestChallenge,
): string {
  const ha1 = md5(`${username}:${realm}:${password}`);
  const ha2 = md5(`${method.toUpperCase()}:${uriPath}`);
  let header: string;
  if (qop) {
    const nc = "00000001";
    const cnonce = crypto.randomBytes(8).toString("hex");
    const response = md5(`${ha1}:${nonce}:${nc}:${cnonce}:${qop}:${ha2}`);
    header = `Digest username="${username}", realm="${realm}", nonce="${nonce}", uri="${uriPath}", qop=${qop}, nc=${nc}, cnonce="${cnonce}", response="${response}"`;
  } else {
    const response = md5(`${ha1}:${nonce}:${ha2}`);
    header = `Digest username="${username}", realm="${realm}", nonce="${nonce}", uri="${uriPath}", response="${response}"`;
  }
  if (opaque) header += `, opaque="${opaque}"`;
  return header;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function retsHeaders(userAgent: string, extra: Record<string, string> = {}): Record<string, string> {
  return {
    "User-Agent": userAgent,
    "RETS-Version": "RETS/1.7.2",
    Accept: "*/*",
    "Accept-Encoding": "identity",
    ...extra,
  };
}

const getReplyCode = (xml: string) => parseInt(xml.match(/ReplyCode="(\d+)"/)?.[1] ?? "0", 10);

function parseLoginResponse(xml: string): Record<string, string> {
  const out: Record<string, string> = {};
  const body = xml.match(/<RETS-RESPONSE[^>]*>([\s\S]*?)<\/RETS-RESPONSE>/)?.[1];
  if (!body) return out;
  for (const line of body.split("\n")) {
    const eq = line.indexOf("=");
    if (eq > 0) out[line.slice(0, eq).trim()] = line.slice(eq + 1).trim();
  }
  return out;
}

/** Decode the XML entities RETS servers escape inside COMPACT data rows. */
function decodeEntities(s: string): string {
  return s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;|&#39;/g, "'")
    .replace(/&amp;/g, "&");
}

/** Parse a COMPACT (delimited) RETS response into plain objects. */
function parseCompact(xml: string): { columns: string[]; records: RetsRecord[]; totalCount: number } {
  const delimCode = xml.match(/<DELIMITER value="(\d+)"\s*\/>/)?.[1];
  const delim = delimCode ? String.fromCharCode(parseInt(delimCode, 10)) : "\t";

  const colRow = xml.match(/<COLUMNS>(.*?)<\/COLUMNS>/s)?.[1];
  if (!colRow) return { columns: [], records: [], totalCount: 0 };

  // Rows begin and end with the delimiter.
  const columns = colRow.split(delim).filter((c) => c.trim() !== "");
  const records = [...xml.matchAll(/<DATA>(.*?)<\/DATA>/gs)].map((m) => {
    const parts = m[1].split(delim);
    const values = parts[0] === "" ? parts.slice(1) : parts;
    const rec: RetsRecord = {};
    columns.forEach((col, i) => {
      rec[col] = decodeEntities((values[i] ?? "").trim());
    });
    return rec;
  });

  const count = xml.match(/<COUNT Records="(\d+)"/)?.[1];
  return { columns, records, totalCount: count ? parseInt(count, 10) : records.length };
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

// ─── Session ─────────────────────────────────────────────────────────────────

interface RetsSession {
  cookie: string;
  searchUrl: string;
}

// Module-level cache — persists across warm serverless invocations.
let _session: { data: RetsSession; expiresAt: number } | null = null;
let _loggingIn: Promise<RetsSession> | null = null;

async function login(): Promise<RetsSession> {
  const { loginUrl, username, password, userAgent } = getConfig();
  const url = new URL(loginUrl);

  // 1. Probe for the auth challenge.
  const probe = await fetch(loginUrl, { headers: retsHeaders(userAgent), cache: "no-store" });
  let res = probe;

  if (probe.status === 401) {
    const challenge = probe.headers.get("WWW-Authenticate") ?? "";
    const authorization = challenge.toLowerCase().startsWith("digest")
      ? buildDigestHeader(username, password, "GET", url.pathname + url.search, parseDigestChallenge(challenge))
      : "Basic " + Buffer.from(`${username}:${password}`).toString("base64");
    // 2. Authenticated request.
    res = await fetch(loginUrl, {
      headers: retsHeaders(userAgent, { Authorization: authorization }),
      cache: "no-store",
    });
  }

  if (!res.ok) throw new Error(`GAMLS login failed: HTTP ${res.status}`);
  const xml = await res.text();
  const code = getReplyCode(xml);
  if (code !== 0) throw new Error(`GAMLS login error: ReplyCode ${code}`);

  const caps = parseLoginResponse(xml);
  const search = caps.Search ?? "/rets/server/search";
  // Keep every cookie the server sets (some servers split session + load-balancer cookies).
  const cookies =
    typeof res.headers.getSetCookie === "function"
      ? res.headers.getSetCookie()
      : [res.headers.get("set-cookie") ?? ""];
  return {
    cookie: cookies.map((c) => c.split(";")[0]).filter(Boolean).join("; "),
    searchUrl: search.startsWith("http") ? search : `${url.origin}${search}`,
  };
}

function invalidateSession() {
  _session = null;
}

async function getSession(): Promise<RetsSession> {
  if (_session && Date.now() < _session.expiresAt) return _session.data;
  // Collapse concurrent logins into one.
  _loggingIn ??= login().finally(() => {
    _loggingIn = null;
  });
  const data = await _loggingIn;
  // Server timeout is 30 min — refresh a little early.
  _session = { data, expiresAt: Date.now() + 25 * 60 * 1000 };
  return data;
}

/**
 * GAMLS caps concurrent requests per session (~5) and answers 20210
 * "too many queries" when exceeded. Gate every request through a small pool.
 */
const MAX_CONCURRENT = 4;
let _active = 0;
const _waiting: (() => void)[] = [];

async function withSlot<T>(fn: () => Promise<T>): Promise<T> {
  if (_active >= MAX_CONCURRENT) await new Promise<void>((r) => _waiting.push(r));
  _active++;
  try {
    return await fn();
  } finally {
    _active--;
    _waiting.shift()?.();
  }
}

/** GET a search URL with the session cookie; re-login once on 401. */
async function retsSearch(qs: URLSearchParams): Promise<string> {
  const { userAgent } = getConfig();
  return withSlot(async () => {
    for (let attempt = 0; ; attempt++) {
      const session = await getSession();
      const res = await fetch(`${session.searchUrl}?${qs}`, {
        headers: retsHeaders(userAgent, { Cookie: session.cookie }),
        cache: "no-store",
      });
      if (res.status === 401 && attempt === 0) {
        invalidateSession();
        continue;
      }
      if (!res.ok) throw new Error(`GAMLS search HTTP ${res.status}`);
      const xml = await res.text();
      // 20210 = too many outstanding queries — brief backoff, then retry.
      if (getReplyCode(xml) === 20210 && attempt < 3) {
        await sleep(400 * (attempt + 1));
        continue;
      }
      return xml;
    }
  });
}

// ─── Property search ─────────────────────────────────────────────────────────

/**
 * Columns requested for result cards. All are SystemNames confirmed on the
 * GAMLS server (Journey Realty project). With StandardNames=1 the response
 * uses StandardNames where they exist.
 */
export const SELECT_SUMMARY = [
  "ListingId",
  "ListPrice",
  "MlsStatus",
  "StreetNumber",
  "StreetDirPrefix",
  "StreetName",
  "StreetSuffix",
  "UnitNumber",
  "City",
  "StateOrProvince",
  "PostalCode",
  "CountyOrParish",
  "BedroomsTotal",
  "BathroomsFull",
  "BathroomsHalf",
  "AboveGradeFinishedArea", // sqft — LivingArea exists in metadata but is not returned
  "LotSizeAcres",
  "PropertySubType",
  "YearBuilt",
  "DaysOnMarket",
  "ListingContractDate",
  "ModificationTimestamp",
  "ListAgent",
  "ListOffice",
].join(",");

/** Detail view — adds remarks, agent, financials, and feature lists. */
export const SELECT_DETAIL = [
  ...SELECT_SUMMARY.split(","),
  "PublicRemarks",
  "AttributionContactPhone",
  "ShowingContactName",
  "ShowingContactPhone",
  "Latitude",
  "Longitude",
  "ParkingTotal",
  "ParkingFeatures",
  "Heating",
  "Cooling",
  "AssociationFee",
  "TaxAnnualAmount",
  "SubdivisionName",
  "Levels",
  "FireplacesTotal",
  "PoolFeatures",
  "WaterfrontFeatures",
  "Utilities",
  "Sewer",
  "WaterSource",
  "FoundationDetails",
  "Roof",
  "ArchitecturalStyle",
  "CommunityFeatures",
  "LaundryFeatures",
  "InteriorFeatures",
  "ExteriorFeatures",
].join(",");

/** Classes that rejected a Select (20202) — query those without one from now on. */
const _selectRejected = new Set<string>();

export interface PropertySearchResult {
  records: RetsRecord[];
  totalCount: number;
}

export async function searchProperty(opts: {
  cls: GamlsClass;
  query: string;
  select?: string;
  /** Rows per page (RETS Limit). */
  limit?: number;
  /** 1-based row offset (RETS Offset) — page N starts at (N-1) * limit + 1. */
  offset?: number;
}): Promise<PropertySearchResult> {
  const { cls, query, limit = 24, offset = 1 } = opts;
  const select = opts.select ?? SELECT_SUMMARY;
  /**
   * GAMLS quirk (found on Journey Realty): (ListOffice=...) is only accepted
   * with StandardNames=0. With StandardNames=1 the server answers 20200
   * "Unknown Query Field". Office queries therefore run with StandardNames=0.
   */
  const standardNames = /\bListOffice=/.test(query) ? 0 : 1;
  const rejectKey = `${standardNames}:${cls}:${select === SELECT_SUMMARY ? "summary" : "detail"}`;

  const build = (sel: string | undefined) => {
    const qs = new URLSearchParams({
      SearchType: "Property",
      Class: cls,
      QueryType: "DMQL2",
      Format: "COMPACT-DECODED",
      StandardNames: String(standardNames),
      Query: query,
      Count: "1",
      Limit: String(limit),
      Offset: String(offset),
    });
    if (sel) qs.set("Select", sel);
    return qs;
  };

  let xml = await retsSearch(build(_selectRejected.has(rejectKey) ? undefined : select));
  let code = getReplyCode(xml);

  // 20202 = invalid Select for this class (e.g. LAND has no BedroomsTotal).
  if (code === 20202) {
    console.warn(`[gamls] Select rejected for class ${cls}; retrying without Select.`);
    _selectRejected.add(rejectKey);
    xml = await retsSearch(build(undefined));
    code = getReplyCode(xml);
  }

  if (code === 20201) return { records: [], totalCount: 0 }; // no records
  if (code !== 0) throw new Error(`GAMLS search ReplyCode ${code} (class ${cls}, query ${query})`);

  const { records, totalCount } = parseCompact(xml);
  return { records, totalCount };
}

// ─── Photos (Media:Media) ────────────────────────────────────────────────────

export interface GamlsPhoto {
  url: string;
  thumbnailUrl: string;
}

const PHOTO_TTL = 5 * 60 * 1000;
const _photoCache = new Map<string, { photos: GamlsPhoto[]; at: number }>();
const IMAGE_TYPES = new Set(["jpeg", "jpg", "png", "webp", "gif"]);

/**
 * Ordered photo URLs for a listing (preferred first, then MediaOrder).
 * Photos live on a public CDN (gamls-assets.cdn-connectmls.com); only the
 * metadata lookup needs the RETS session. Returns [] on any failure.
 */
export async function getListingPhotos(listingId: string): Promise<GamlsPhoto[]> {
  const hit = _photoCache.get(listingId);
  if (hit && Date.now() - hit.at < PHOTO_TTL) return hit.photos;

  try {
    const xml = await retsSearch(
      new URLSearchParams({
        SearchType: "Media",
        Class: "Media",
        QueryType: "DMQL2",
        Format: "COMPACT-DECODED",
        StandardNames: "0",
        Query: `(MediaResourceId=${listingId})`,
        Select: "MediaOrder,MediaURL,MediaThumbnailURL,PreferredPhoto,MediaType",
        Count: "1",
        Limit: "60",
        Offset: "1",
      }),
    );
    const code = getReplyCode(xml);
    if (code !== 0) {
      // Only cache a genuine "no photos" answer, not transient errors.
      if (code === 20201) _photoCache.set(listingId, { photos: [], at: Date.now() });
      return [];
    }

    const photos = parseCompact(xml)
      .records.map((r) => ({
        url: r.MediaURL ?? "",
        thumbnailUrl: r.MediaThumbnailURL ?? "",
        order: parseInt(r.MediaOrder ?? "0", 10),
        preferred: r.PreferredPhoto?.toUpperCase() === "Y",
        type: (r.MediaType ?? "").toLowerCase().trim(),
      }))
      .filter((p) => {
        if (!p.url) return false;
        if (p.type) return IMAGE_TYPES.has(p.type);
        return IMAGE_TYPES.has(p.url.split("?")[0].split(".").pop()?.toLowerCase() ?? "");
      })
      .sort((a, b) => Number(b.preferred) - Number(a.preferred) || a.order - b.order)
      .map((p) => ({ url: p.url, thumbnailUrl: p.thumbnailUrl || p.url }));

    _photoCache.set(listingId, { photos, at: Date.now() });
    return photos;
  } catch (err) {
    console.error(`[gamls] photo lookup failed for ${listingId}`, err);
    return [];
  }
}

/**
 * Cover photo URL for each listing, resolved before the page renders (as on
 * Journey). GAMLS caps concurrent requests per session, so lookups run in
 * chunks; results are cached for 5 minutes, so repeat page views are instant.
 */
const PHOTO_CONCURRENCY = 4;

export async function getBatchCoverPhotos(listingIds: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  for (let i = 0; i < listingIds.length; i += PHOTO_CONCURRENCY) {
    const chunk = listingIds.slice(i, i + PHOTO_CONCURRENCY);
    const settled = await Promise.allSettled(chunk.map((id) => getListingPhotos(id)));
    settled.forEach((r, j) => {
      if (r.status === "fulfilled" && r.value[0]) out.set(chunk[j], r.value[0].url);
    });
  }
  return out;
}

// ─── Agents (Agent:Member) ───────────────────────────────────────────────────

export interface GamlsAgent {
  name: string;
  officeName?: string;
  phone?: string;
  email?: string;
}

const _agentCache = new Map<string, GamlsAgent | null>();

/** Real name + office for a GAMLS agent code (ListAgent). Cached; null if unknown. */
export async function resolveAgent(agentCode: string | undefined): Promise<GamlsAgent | null> {
  if (!agentCode) return null;
  if (_agentCache.has(agentCode)) return _agentCache.get(agentCode) ?? null;

  try {
    const xml = await retsSearch(
      new URLSearchParams({
        SearchType: "Agent",
        Class: "Member",
        QueryType: "DMQL2",
        Format: "COMPACT-DECODED",
        StandardNames: "0",
        Query: `(UserId=${agentCode})`,
        Select: "UserId,FirstName,LastName,MemberFullName,OfficeName",
        Count: "1",
        Limit: "1",
        Offset: "1",
      }),
    );
    const r = getReplyCode(xml) === 0 ? parseCompact(xml).records[0] : undefined;
    const name = r ? r.MemberFullName?.trim() || [r.FirstName, r.LastName].filter(Boolean).join(" ").trim() : "";
    const agent = name ? { name, officeName: r?.OfficeName?.trim() || undefined } : null;
    _agentCache.set(agentCode, agent);
    return agent;
  } catch (err) {
    console.warn(`[gamls] agent lookup failed for ${agentCode}`, err);
    return null; // don't cache transient failures
  }
}

/** ShowingTime / CSS placeholders that show up in ShowingContactName. */
const AGENT_NAME_GARBAGE = new Set([
  "text agent", "agent", "showing agent", "contact agent", "call agent",
  "see agent", "css agent", "supra agent", "agent name", "n/a",
]);

export function isGarbageAgentName(name: string | undefined): boolean {
  return !name?.trim() || AGENT_NAME_GARBAGE.has(name.trim().toLowerCase());
}
