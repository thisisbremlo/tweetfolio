import { SPONSOR_CARDS } from "./sponsor-cards.gen";

export type Sponsor = {
  name: string;
  tagline: string;
  url: string;
  icon: string;
  /**
   * Pin this sponsor into the fan at the top of the page, in its middle slot, instead
   * of a random post. Leave it off and the sponsor only appears in the list/card slots.
   */
  hero?: boolean;
};

/** Where a sponsor can appear. Each placement is reported separately in analytics. */
export type SponsorSlot = "hero" | "intro" | "grid";

function slug(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/** The sponsor's key in the card manifest and in any analytics that carry a name. */
export const sponsorSlug = (sponsor: Sponsor) => slug(sponsor.name);

/**
 * The card the fan draws for a sponsor: a snapshot of their own og:image, written into
 * public/sponsors by `bun run sponsors:cards`. Null means no card could be read — the tile then
 * shows their mark instead, on the site's ground.
 */
export const sponsorCard = (sponsor: Sponsor) => SPONSOR_CARDS[slug(sponsor.name)] ?? null;

/**
 * The link a sponsor is paid for, tagged so the owner can tell in the sponsor's own
 * analytics, without a dashboard on our side, which slot earned the visit.
 */
export function sponsorHref(sponsor: Sponsor, slot: SponsorSlot): string {
  try {
    const url = new URL(sponsor.url);
    url.searchParams.set("utm_source", "tweetfolio");
    url.searchParams.set("utm_medium", "sponsor");
    url.searchParams.set("utm_campaign", slug(sponsor.name));
    url.searchParams.set("utm_content", slot);
    return url.toString();
  } catch {
    return sponsor.url;
  }
}

// One sponsor for now. The icon is their favicon, copied into public/sponsors; the fan's tile is
// their site's own preview card, snapshotted there by `bun run sponsors:cards`.
export const sponsors: Sponsor[] = [
  {
    name: "Lunicons",
    tagline: "2,400+ SVG icons for your next project",
    url: "https://lunicons.app/",
    icon: "/sponsors/lunicons.png",
    hero: true,
  },
];
