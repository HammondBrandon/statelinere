import type { Metadata } from "next";
import PageHero from "@/components/ui/PageHero";
import AppfolioListings from "@/components/rentals/AppfolioListings";
import { photos, site } from "@/lib/site";

export const metadata: Metadata = {
  title: "Available Rentals",
  description: `See every rental currently available from ${site.pmName} in Georgia and Alabama, and apply online.`,
};

export default function RentalsPage() {
  return (
    <>
      <PageHero short image={photos.bohoLiving} eyebrow={site.pmName} title="Available Rentals" script="ready when you are" />
      <section className="bg-cream pb-24">
        <div className="container-x relative z-10 -mt-10">
          <AppfolioListings />
        </div>
      </section>
    </>
  );
}
