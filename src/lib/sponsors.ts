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
  /** Artwork for the fan slot; falls back to `icon` when unset. */
  heroImage?: string;
};

// One sponsor for now. The icon is their favicon, copied into public/sponsors.
export const sponsors: Sponsor[] = [
  {
    name: "Lunicons",
    tagline: "2,400+ SVG icons for your next project",
    url: "https://lunicons.app/",
    icon: "/sponsors/lunicons.png",
  },
];
