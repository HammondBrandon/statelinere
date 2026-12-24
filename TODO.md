# Stateline Realty To-Do

Updated December 23, 2026

## Before switching the domains

- [ ] **Vercel:** connect the GitHub repo and check that the `main` branch deploys
- [ ] **Vercel:** add the `GAMLS_RETS_*` values from `.env.local`, then redeploy (without them the site shows sample listings)
- [ ] **Resend:** verify `statelinerealtyco.com`, add `RESEND_API_KEY` in Vercel, and redeploy (until then, forms say "Thank you" but no email is sent)
- [ ] **Resend:** send a test from each form
  - Contact page → `statelinerealtyco@gmail.com`
  - Property Management page → `statelinepropertymanagement@gmail.com`
- [ ] Replace or remove the made-up homepage stats: "15+ years local" and "500+ families helped" (`src/app/page.tsx`)
- [ ] Check the site on its `.vercel.app` address: Find a Home, Rentals, homepage reviews

## Switching the domains

- [ ] **Vercel:** add all four domains
  - `www.statelinerealtyco.com`: main domain, connected to Production
  - `statelinerealtyco.com`: redirect to the www version
  - `www.statelinerentals.net` and `statelinerentals.net`: connected to Production, **no redirect** (the code handles these)
- [ ] **GoDaddy, both domains:** change the `www` CNAME and the `@` A record to the values Vercel shows. Turn off Forwarding or parking if it's on. Leave the nameservers and the `google-site-verification` TXT record alone.
- [ ] Test every old URL (list below)
- [ ] **Google Search Console:** submit `https://www.statelinerealtyco.com/sitemap.xml` and use Change of Address for statelinerentals.net

### Redirects to test

| Old URL | Should land on |
|---|---|
| `statelinerealtyco.com` | `www.statelinerealtyco.com` |
| `www.statelinerealtyco.com/home` | `/` |
| `www.statelinerealtyco.com/listings` | `/properties` |
| `www.statelinerealtyco.com/agents` | `/about` |
| `statelinerentals.net` (with and without www) | `/property-management` |
| `www.statelinerentals.net/home` | `/property-management` |
| `www.statelinerentals.net/available-rentals` | `/rentals` |
| `www.statelinerentals.net/contact` | `/contact` |
| `www.statelinerentals.net/testimonials` | `/property-management` |

## Needed from the client

- [x] Portal links (`portals` in `src/lib/site.ts`)
  - [x] Pay Rent (uses the Tenant Portal link)
  - [x] Apply Online (goes to the rental listings at `/rentals`)
  - [x] Tenant Portal (also used by Maintenance Request)
  - [x] Owner Portal
- [ ] Joanna Dowda's email (`src/lib/team.ts`)
- [ ] Sales office hours; the Contact page shows only the rentals office hours for now
- [ ] Confirm the towns and counties served (`serviceAreas` in `src/lib/site.ts`)
- [ ] The real company story for the About page
- [ ] Review of the privacy policy, ideally by their attorney
- [ ] Read and approve the four Journal posts, which are drafts (`src/lib/journal.ts`)
- [ ] Local photos to replace the stock ones, where wanted
- [ ] Fix the typo on the old rentals contact page if it stays up: `statelinepropetymanagement@gmail.com` is missing an "r"

## Alabama MLS (on hold)

- [ ] Get the `hammondidx` password from Greater Alabama MLS (ask in ticket 120375 for the reset to be resent)
- [ ] Restore the saved code with `git apply alabama-mls.patch`, then test it against their real server. It may need small fixes if the site has changed since.
- [ ] Back up `alabama-mls.patch`. It isn't in Git and exists only on the computer it was made on.
- [ ] Once live: send Greater Alabama MLS the active-accounts report on the 1st of each month

## Housekeeping

- [ ] Back up the full-size team photos in `public/images/agents`. They aren't in Git either.
