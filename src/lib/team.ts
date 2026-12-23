/**
 * The Stateline team, in display order: brokers first, then agents A–Z by last name.
 * Titles, licenses, phones, and emails are from statelinerealtyco.com/agents,
 * except Amy's and Joanna's licenses and Joanna's phone, which the client confirmed directly.
 * Photos are built by scripts/make-team-photos.mjs.
 */
export type TeamMember = {
  name: string;
  role: string;
  /** States licensed in; omitted when unconfirmed. */
  licensed?: string;
  phone?: string;
  email?: string;
  photo: string;
};

const photo = (slug: string) => `/images/team/${slug}.jpg`;

export const team: TeamMember[] = [
  { name: "Amanda Walker", role: "Qualifying Broker / REALTOR®", licensed: "Georgia & Alabama", phone: "(678) 633-9672", email: "statelineamanda@gmail.com", photo: photo("amanda-walker") },
  { name: "Tabetha Robison", role: "Managing Broker / REALTOR®", licensed: "Georgia & Alabama", phone: "(678) 378-2791", email: "statelinetabetha@gmail.com", photo: photo("tabetha-robison") },
  { name: "Laura Carroll", role: "REALTOR®", licensed: "Georgia", phone: "(404) 406-2679", email: "laura.lc.realtor@gmail.com", photo: photo("laura-carroll") },
  { name: "Tiffany Denton", role: "REALTOR®", licensed: "Georgia & Alabama", phone: "(470) 776-3322", email: "statelinetiffany@gmail.com", photo: photo("tiffany-denton") },
  // TODO: not on the current site; confirm title and email.
  { name: "Joanna Dowda", role: "Agent", licensed: "Georgia & Alabama", phone: "(678) 480-2613", photo: photo("joanna-dowda") },
  { name: "Allison Gilley", role: "REALTOR®", licensed: "Georgia", phone: "(678) 552-7205", email: "statelineallison@gmail.com", photo: photo("allison-gilley") },
  { name: "Katie McClain", role: "REALTOR®", licensed: "Georgia & Alabama", phone: "(678) 983-4442", email: "soldbykatie@icloud.com", photo: photo("katie-mcclain") },
  { name: "Amy Ogle", role: "REALTOR®", licensed: "Georgia & Alabama", phone: "(404) 747-5943", email: "statelineamy@gmail.com", photo: photo("amy-ogle") },
  { name: "Matthew Simmons", role: "REALTOR®", licensed: "Georgia & Alabama", phone: "(470) 514-8817", email: "mwsimmons360@gmail.com", photo: photo("matthew-simmons") },
  { name: "Danielle Tackett", role: "REALTOR®", licensed: "Georgia", phone: "(678) 332-7642", email: "buyandsellwithdaniellega@gmail.com", photo: photo("danielle-tackett") },
];

export const teamGroupPhoto = photo("group-lake");
