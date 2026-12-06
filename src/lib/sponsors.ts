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
  /**
   * The card the fan slot draws. It is normally read from the sponsor's own site — their
   * og:image, the picture they already publish for link previews — and set by src/lib/og.server.ts;
   * a value here overrides that. Without a card the tile falls back to `icon`, centred on it.
   */
  heroImage?: string;
};

/** Where a sponsor can appear. Each placement is reported separately in analytics. */
export type SponsorSlot = "hero" | "intro" | "grid";

function slug(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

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

// One sponsor for now. The icon is their favicon, copied into public/sponsors; the fan shows
// their site's own og:image, which needs no artwork from us.
export const sponsors: Sponsor[] = [
  {
    name: "Lunicons",
    tagline: "2,400+ SVG icons for your next project",
    url: "https://lunicons.app/",
    icon: "/sponsors/lunicons.png",
    hero: true,
  },
];
