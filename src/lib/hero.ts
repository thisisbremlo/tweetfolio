/**
 * The fan at the top of the page. Its pictures are ordinary archive posts drawn at
 * random, so every visit looks different, and a sponsor can be pinned into it later
 * without touching the layout: mark the sponsor `hero` in src/lib/sponsors.ts and it
 * takes the middle slot, with the remaining slots still filled by random posts.
 */
import type { Sponsor } from "./sponsors";

/**
 * Which drawn item lands in which fan slot, left to right. The middle entry is the
 * centre of the fan, and buildHero puts a pinned sponsor at index 0 — so this array is
 * the contract that keeps a "fixed entry" in the middle rather than in the component.
 */
export const HERO_SLOT_ORDER: readonly number[] = [3, 1, 0, 2, 4];

export const HERO_SLOTS = HERO_SLOT_ORDER.length;

/** Only what the fan reads, so a Tweet or anything tweet-shaped can be passed in. */
export type HeroPost = {
  id: string;
  url: string;
  authorName: string;
  degraded: boolean;
  media: { src: string; poster: string | null } | null;
};

export type HeroItem = {
  key: string;
  kind: "post" | "sponsor";
  href: string;
  image: string;
  label: string;
};

export function buildHero(input: {
  posts: HeroPost[];
  sponsors: Sponsor[];
  random?: () => number;
}): HeroItem[] {
  const random = input.random ?? Math.random;

  // A pinned sponsor leads the list, and the fan renders the first item in its middle
  // slot, so "fixed entry" means "centre of the fan" by construction.
  const pinned: HeroItem[] = input.sponsors
    .filter((s) => s.hero)
    .slice(0, HERO_SLOTS)
    .map((s) => ({
      key: `sponsor-${s.name}`,
      kind: "sponsor",
      href: s.url,
      image: s.heroImage ?? s.icon,
      label: s.name,
    }));

  const wanted = HERO_SLOTS - pinned.length;
  if (wanted <= 0) return pinned;

  // Degraded posts have no picture to show, so they never take a slot.
  const pool = input.posts.filter((p) => p.media && !p.degraded).slice();
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const here = pool[i];
    const there = pool[j];
    if (!here || !there) continue;
    pool[i] = there;
    pool[j] = here;
  }

  const posts: HeroItem[] = pool.slice(0, wanted).map((p) => ({
    key: `post-${p.id}`,
    kind: "post",
    href: p.url,
    image: p.media?.poster ?? p.media?.src ?? "",
    label: p.authorName,
  }));

  return [...pinned, ...posts];
}
