/**
 * Stateline Realty Co. — business details used across the site.
 *
 * Everything marked TODO is a placeholder until the client confirms it.
 * Change it here and it updates the header, footer, contact page, schema, etc.
 */

/** AppFolio tenant login. Tenants pay rent and request maintenance after signing in. */
const tenantPortal =
  "https://account.appfolio.com/realms/foliospace/protocol/openid-connect/auth?activation_state&client_id=client-e99aafee-f4a1-4437-905b-965425c83629&portfolio_uuid=478d1649-ff33-11f1-8fa2-06d5f2478727&redirect_uri=https%3A%2F%2Fstatelinepropmgmt.appfolio.com%2Fconnect%2Fusers%2Foauth%2Fcallback&response_type=code&scope=openid&session_timed_out=false&state";

export const site = {
  name: "Stateline Realty Co.",
  shortName: "Stateline",
  pmName: "Stateline Property Management",
  tagline: "Home on both sides of the line.",
  description:
    "Stateline Realty Co. helps families buy, sell, and rent homes across Georgia and Alabama, with full-service property management for owners and investors.",
  url: "https://www.statelinerealtyco.com", // TODO: confirm domain

  // Sales details are from statelinerealtyco.com; pm* (rentals) from statelinerentals.net.
  phone: "(678) 257-5157",
  phoneHref: "tel:+16782575157",
  pmPhone: "(678) 257-5156",
  pmPhoneHref: "tel:+16782575156",
  email: "statelinerealtyco@gmail.com",
  pmEmail: "statelinepropertymanagement@gmail.com",
  address: {
    street: "118 Wood Alley",
    city: "Bowdon",
    state: "GA",
    zip: "30108",
  },
  // Rentals office only. TODO: add sales hours once the client confirms them.
  pmHours: [
    { days: "Monday – Friday", time: "9:00 AM – 5:00 PM" },
    { days: "Saturday – Sunday", time: "Closed" },
  ],

  social: {
    facebook: "https://www.facebook.com/profile.php?id=61582635617365",
    instagram: "https://www.instagram.com/statelinerealtyco/",
  },

  /** Live reviews shown on the homepage */
  rateMyAgent: {
    widgetId: "11841",
    profile: "https://www.ratemyagent.com/real-estate-agency/stateline-realty-co-llc-b03wy2/sales/overview",
  },

  /** AppFolio account that hosts the live rental listings (same feed as statelinerentals.net). */
  appfolioHost: "statelinepropmgmt.appfolio.com",

  /** AppFolio portal links. Renters apply from a listing, so applyOnline goes to our rentals page. */
  portals: {
    tenantPortal,
    ownerPortal:
      "https://statelinepropmgmt.appfolio.com/oportal/users/log_in?portfolio_uuid=478d1649-ff33-11f1-8fa2-06d5f2478727",
    applyOnline: "/rentals",
    payRent: tenantPortal,
  },
} as const;

/**
 * Areas served on each side of the state line.
 * TODO: replace with the client's actual market.
 */
export const serviceAreas = {
  GA: {
    label: "Georgia",
    blurb:
      "Small-town streets, lake weekends, and easy drives into the city — Georgia living with room to breathe.",
    image:
      "https://images.unsplash.com/photo-1558036117-15d82a90b9b1",
    towns: ["Columbus", "LaGrange", "West Point", "Carrollton", "Tallapoosa", "Bremen"],
    /** Counties for the default MLS search area. Must match GAMLS CountyOrParish values. */
    counties: ["Muscogee", "Harris", "Troup", "Heard", "Carroll", "Haralson"],
  },
  AL: {
    label: "Alabama",
    blurb:
      "Wide-open land, friendly neighbors, and some of the best value in the Southeast just across the line.",
    image:
      "https://images.unsplash.com/photo-1500382017468-9049fed747ef",
    towns: ["Phenix City", "Valley", "Lanett", "Heflin", "Roanoke", "Auburn"],
    counties: ["Russell", "Lee", "Chambers", "Randolph", "Cleburne"],
  },
} as const;

export const nav = [
  { label: "Find a Home", href: "/properties" },
  { label: "Buy", href: "/buy" },
  { label: "Sell", href: "/sell" },
  { label: "Property Management", href: "/property-management" },
  { label: "About", href: "/about" },
  { label: "Journal", href: "/journal" },
] as const;

/** Placeholder photography (Unsplash) for home/lifestyle imagery. Swap for client photos later. */
export const photos = {
  sunsetField: "https://images.unsplash.com/photo-1500382017468-9049fed747ef",
  softLiving: "https://images.unsplash.com/photo-1616486338812-3dadae4b4ace",
  kitchenWhite: "https://images.unsplash.com/photo-1507089947368-19c1da9775ae",
  bohoLiving: "https://images.unsplash.com/photo-1631679706909-1844bbd07221",
  porchHome: "https://images.unsplash.com/photo-1570129477492-45c003edd2be",
} as const;

/** Real Stateline office photography (public/images/office photos). */
const officePhoto = (n: number) => `/images/office photos/Stateline-${n}.jpg`;
export const office = {
  hallwayBench: officePhoto(22),
  lounge: officePhoto(27),
  loungeWithSign: officePhoto(18),
  frontDoors: officePhoto(20),
  storefront: officePhoto(33),
  storefrontStreet: officePhoto(21),
  hangingSign: officePhoto(19),
  conferenceRoom: officePhoto(25),
  conferenceTable: officePhoto(10),
  glassConference: officePhoto(23),
  agentOffice: officePhoto(26),
  agentDesk: officePhoto(5),
  pmOffice: officePhoto(31),
  workDesk: officePhoto(30),
} as const;

/** Build an optimized Unsplash URL at a given width. */
export function unsplash(url: string, width = 1600): string {
  if (!url.includes("images.unsplash.com")) return url;
  return `${url}?auto=format&fit=crop&w=${width}&q=80`;
}