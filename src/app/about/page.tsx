import type { Metadata } from "next";
import Image from "next/image";
import PageHero from "@/components/ui/PageHero";
import SectionHeading from "@/components/ui/SectionHeading";
import Reveal from "@/components/ui/Reveal";
import { ButtonLink } from "@/components/ui/Button";
import { office, site } from "@/lib/site";
import { team, teamGroupPhoto } from "@/lib/team";

const officeGallery = [
  { src: office.loungeWithSign, alt: "Client lounge with leather sofas" },
  { src: office.glassConference, alt: "Glass-walled conference room" },
  { src: office.agentOffice, alt: "Agent office with a reclaimed wood wall" },
  { src: office.workDesk, alt: "Private office desk" },
];

export const metadata: Metadata = {
  title: "About Us",
  description: `Meet ${site.name}, a locally owned real estate and property management team serving Georgia and Alabama.`,
};

const values = [
  ["Local first", "We live here too. We shop at the same stores and cheer at the same Friday night games."],
  ["Straight talk", "Honest pricing, honest advice, and quick answers when you call."],
  ["Both sides of the line", "Licensed and active in Georgia and Alabama, so your search never stops at a border."],
];

export default function AboutPage() {
  return (
    <>
      <PageHero image={office.storefront} eyebrow="About us" title="Stateline Realty Co." script="your neighbors in real estate" />

      <section className="bg-white py-24">
        <div className="container-x grid items-center gap-14 lg:grid-cols-2">
          <Reveal>
            <SectionHeading
              align="left"
              eyebrow="Our story"
              title="Built on the Line"
              script="and proud of it"
              intro={
                <>
                  {/* TODO: client's real story */}
                  <p>
                    Stateline Realty Co. was founded on a simple idea: the best place to live isn&apos;t
                    always on one side of a map line. Our team helps buyers, sellers, renters, and
                    property owners make smart moves across Georgia and Alabama.
                  </p>
                  <p className="mt-4">
                    Today we offer full-service real estate sales alongside Stateline Property
                    Management, so whether you&apos;re buying your first home or growing a rental portfolio,
                    you have one local team in your corner.
                  </p>
                </>
              }
            />
          </Reveal>
          <Reveal delay={120} className="grid grid-cols-2 gap-4">
            <div className="relative aspect-[3/4] overflow-hidden rounded-3xl">
              <Image
                src={office.hangingSign}
                alt="Stateline Realty Co. and Stateline Property Management sign outside the office"
                fill
                sizes="(min-width:1024px) 25vw, 50vw"
                className="object-cover"
              />
            </div>
            <div className="relative mt-12 aspect-[3/4] overflow-hidden rounded-3xl">
              <Image
                src={office.conferenceRoom}
                alt="Conference room at the Stateline office"
                fill
                sizes="(min-width:1024px) 25vw, 50vw"
                className="object-cover"
              />
            </div>
          </Reveal>
        </div>
      </section>

      <section className="bg-cream py-24">
        <div className="container-x grid gap-6 md:grid-cols-3">
          {values.map(([t, d], i) => (
            <Reveal key={t} delay={i * 100} className="rounded-3xl bg-white p-8 text-center">
              <p className="font-script text-4xl text-teal">{t}</p>
              <p className="mt-3 leading-relaxed">{d}</p>
            </Reveal>
          ))}
        </div>
      </section>

      {/* ── Visit the office ─────────────────────────────────────────── */}
      <section className="bg-white pt-24">
        <div className="container-x">
          <Reveal>
            <SectionHeading
              eyebrow="Visit the office"
              title="Come Sit a Spell"
              script="the coffee's on"
              intro={
                <p>
                  Stop by {site.address.street} in {site.address.city}. Whether you&apos;re buying, selling,
                  renting, or just have a question, there&apos;s always a seat for you.
                </p>
              }
            />
          </Reveal>
          <div className="mt-14 grid grid-cols-2 gap-4 lg:grid-cols-4">
            {officeGallery.map((g, i) => (
              <Reveal key={g.src} delay={i * 80} className={i % 2 ? "lg:mt-12" : ""}>
                <div className="relative aspect-[4/5] overflow-hidden rounded-3xl">
                  <Image
                    src={g.src}
                    alt={g.alt}
                    fill
                    sizes="(min-width:1024px) 25vw, 50vw"
                    className="object-cover transition-transform duration-700 hover:scale-105"
                  />
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-white py-24">
        <div className="container-x">
          <Reveal>
            <SectionHeading eyebrow="The team" title="Meet the People" script="behind the sunshine" />
          </Reveal>
          <Reveal className="mt-14">
            <div className="relative aspect-[3/2] overflow-hidden rounded-[2rem] lg:aspect-[2/1]">
              <Image
                src={teamGroupPhoto}
                alt="The Stateline Realty Co. team standing together beside a lake"
                fill
                sizes="(min-width:1280px) 1280px, 100vw"
                className="object-cover object-[50%_70%]"
              />
            </div>
          </Reveal>
          <ul className="mt-14 grid grid-cols-2 gap-x-4 gap-y-12 sm:gap-x-6 md:grid-cols-3 lg:grid-cols-5">
            {team.map((m, i) => (
              <Reveal as="li" key={m.name} delay={(i % 5) * 80} className="text-center">
                <div className="relative aspect-[4/5] overflow-hidden rounded-3xl bg-cream">
                  <Image
                    src={m.photo}
                    alt={`${m.name}, ${m.role}`}
                    fill
                    sizes="(min-width:1024px) 20vw, (min-width:768px) 33vw, 50vw"
                    className="object-cover"
                  />
                </div>
                <h3 className="mt-5 font-display text-2xl uppercase tracking-wide text-ink">{m.name}</h3>
                <p className="text-sm font-semibold text-teal-deep">{m.role}</p>
                {m.licensed && <p className="mt-1 text-sm text-ink-muted">{m.licensed}</p>}
                {m.phone && (
                  <a href={`tel:+1${m.phone.replace(/\D/g, "")}`} className="mt-2 block py-1 text-sm text-ink hover:text-teal">
                    {m.phone}
                  </a>
                )}
                {m.email && (
                  <a
                    href={`mailto:${m.email}`}
                    aria-label={`Email ${m.name}`}
                    className="inline-block py-1 text-sm text-ink underline underline-offset-4 hover:text-teal"
                  >
                    Email
                  </a>
                )}
              </Reveal>
            ))}
          </ul>
          <div className="mt-16 text-center">
            <ButtonLink href="/contact">Work With Us</ButtonLink>
          </div>
        </div>
      </section>
    </>
  );
}
