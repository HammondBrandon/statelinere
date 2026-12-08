/**
 * Stateline Realty Co. — business details used across the site.
 *
 * Everything marked TODO is a placeholder until the client confirms it.
 * Change it here and it updates the header, footer, contact page, schema, etc.
 */

export const site = {
  name: "Stateline Realty Co.",
  shortName: "Stateline",
  pmName: "Stateline Property Management",
  tagline: "Home on both sides of the line.",
  description:
    "Stateline Realty Co. helps families buy, sell, and rent homes across Georgia and Alabama, with full-service property management for owners and investors.",
  url: "https://www.statelinerealtyco.com", // TODO: confirm domain

  // TODO: confirm all contact details with client
  phone: "(706) 555-0142",
  phoneHref: "tel:+17065550142",
  pmPhone: "(706) 555-0187",
  pmPhoneHref: "tel:+17065550187",
  email: "hello@statelinerealtyco.com",
  pmEmail: "rentals@statelinerealtyco.com",
  address: {
    street: "100 Main Street",
    city: "Your City",
    state: "GA",
    zip: "30000",
  },
  hours: [
    { days: "Monday – Friday", time: "9:00 AM – 5:30 PM" },
    { days: "Saturday", time: "By appointment" },
  ],

  social: {
    facebook: "https://www.facebook.com/", // TODO
    instagram: "https://www.instagram.com/", // TODO
  },

  /** Tenant / owner portal links (e.g. AppFolio, Buildium, Rentvine). TODO */
  portals: {
    tenantPortal: "#",
    ownerPortal: "#",
    applyOnline: "#",
    payRent: "#",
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
