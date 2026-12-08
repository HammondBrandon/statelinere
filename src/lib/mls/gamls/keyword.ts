/**
 * Turns whatever a visitor types into the search box into an ordered list of
 * DMQL2 clauses to try against GAMLS.
 *
 * RETS has no "search every field" operator, so instead we work out what the
 * visitor most likely typed (ZIP, MLS#, street address, or place/street text)
 * and query the fields that make sense for it. Each kind returns several
 * candidate clauses, most specific first; the caller uses the first candidate
 * that returns results.
 *
 * Verified against the live GAMLS server: `*` wildcards, `|` OR-groups and
 * case-insensitive matching all work; `~` does not.
 *
 * Pure module (no imports) so it is easy to test in isolation.
 */

export type KeywordKind = "zip" | "mls" | "address" | "text";

export interface ParsedKeyword {
  kind: KeywordKind;
  /** DMQL2 clauses (no status/price filters), most specific first. */
  candidates: string[];
  /**
   * True for exact lookups (a specific address or MLS#). These should search
   * every property class and every active-ish status, since the visitor wants
   * that one property wherever it lives.
   */
  lookup: boolean;
}

/**
 * Words that describe the *kind* of road rather than its name. GAMLS stores
 * these inconsistently (a visitor's "Highway 100" is "GA Hwy 100" in the data,
 * "Road" may be "Rd"/"RD"/"Road"), so we leave them out of street matching and
 * rely on the distinctive tokens plus the street number instead.
 */
const NOISE = new Set([
  // road types
  "road", "rd", "street", "st", "drive", "dr", "lane", "ln", "avenue", "ave",
  "boulevard", "blvd", "court", "ct", "circle", "cir", "way", "place", "pl",
  "trail", "trl", "terrace", "ter", "parkway", "pkwy", "loop", "cove", "run",
  "path", "pass", "point", "pt", "ridge", "trace", "trce", "alley", "crossing",
  "xing", "square", "sq", "county",
  // highway words
  "highway", "hwy", "hw", "state", "route", "rt", "rte", "sr", "us", "ga", "al",
  // directions
  "n", "s", "e", "w", "ne", "nw", "se", "sw",
  "north", "south", "east", "west",
]);

const STATE_RE = /^(ga|georgia|al|alabama)$/i;

/** Strip characters that mean something in DMQL2 so input can't alter the query. */
function sanitize(raw: string): string {
  return raw
    .replace(/[()|*~=<>"`+\\;:#]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function streetTokens(words: string[]): string[] {
  const significant = words.filter((w) => !NOISE.has(w.toLowerCase()));
  // If everything was "noise" (e.g. just "Highway"), fall back to the raw words.
  return (significant.length ? significant : words).filter(Boolean);
}

const streetClauses = (tokens: string[]) =>
  tokens.map((t) => `(StreetName=*${t}*)`);

export function parseKeyword(raw: string): ParsedKeyword {
  const cleaned = sanitize(raw);
  if (!cleaned) return { kind: "text", candidates: [], lookup: false };

  // "769 Hwy 100, Tallapoosa, GA 30176" → ["769 Hwy 100", "Tallapoosa", "GA 30176"]
  const parts = cleaned.split(",").map((p) => p.trim()).filter(Boolean);
  let main = parts[0];
  let zip: string | undefined;
  let city: string | undefined;

  for (const extra of parts.slice(1)) {
    const words = extra.split(" ").filter((w) => {
      if (/^\d{5}(-\d{4})?$/.test(w)) {
        zip = w.slice(0, 5);
        return false;
      }
      return !STATE_RE.test(w);
    });
    if (words.length && !city) city = words.join(" ");
  }

  // Pure ZIP.
  if (/^\d{5}(-\d{4})?$/.test(main) && !city) {
    return {
      kind: "zip",
      candidates: [`(PostalCode=${main.slice(0, 5)})`],
      lookup: false,
    };
  }

  // MLS number (GAMLS ListingIds are 8 digits, e.g. 10876221).
  if (/^\d{7,9}$/.test(main)) {
    return { kind: "mls", candidates: [`(ListingId=${main})`], lookup: true };
  }

  // "Tallapoosa GA" / "Tallapoosa GA 30176" typed without commas.
  if (!/^\d/.test(main)) {
    const withZip = main.match(/^(.*\D)\s+(\d{5})$/);
    if (withZip) {
      main = withZip[1];
      zip = withZip[2];
    }
    const withState = main.match(/^(.*\S)\s+(?:ga|georgia|al|alabama)$/i);
    if (withState) main = withState[1];
  }

  const words = main.split(" ").filter(Boolean);

  // Street address: starts with a house number ("769 Highway 100", "12B Elm St").
  if (/^\d+[a-z]?$/i.test(words[0])) {
    const number = words[0];
    const rest = words.slice(1);
    const tokens = streetTokens(rest);
    const base = [`(StreetNumber=${number})`, ...(rest.length ? streetClauses(tokens) : [])];
    const place = city ? `(City=${city})` : zip ? `(PostalCode=${zip})` : "";

    const candidates = [[...base, place].filter(Boolean).join(",")];
    // If the city/ZIP was wrong or spelled differently, still find the address.
    if (place) candidates.push(base.join(","));
    // Last resort: house number + first distinctive street word. Catches a city
    // typed without a comma ("769 Highway 100 Tallapoosa") or a misspelling in
    // the later words, without ever matching on the number alone.
    if (tokens.length > 1) {
      candidates.push([`(StreetNumber=${number})`, ...streetClauses(tokens.slice(0, 1))].join(","));
    }
    return { kind: "address", candidates, lookup: true };
  }

  // Everything else: a city, county, subdivision or street name.
  const text = words.join(" ").replace(/\s+county$/i, "");
  const extra = zip ? `,(PostalCode=${zip})` : "";
  const tokens = streetTokens(words);

  return {
    kind: "text",
    lookup: false,
    candidates: [
      // 1. City or county, exact. This is what most searches are.
      `((City=${text})|(CountyOrParish=${text}))${extra}`,
      // 2. A street name ("Candler Loop", "Hwy 100").
      `${streetClauses(tokens).join(",")}${extra}`,
      // 3. Looser: a city or subdivision containing the text ("Lake", "Hamilton").
      `((City=*${text}*)|(SubdivisionName=*${text}*))${extra}`,
    ],
  };
}
