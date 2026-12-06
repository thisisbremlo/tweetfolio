/**
 * The fan at the top of the page. Its pictures are ordinary archive posts drawn at
 * random, so every visit looks different, and a sponsor can be pinned into it later
 * without touching the layout: mark the sponsor `hero` in src/lib/sponsors.ts and it
 * takes the middle tile, with the remaining tiles still filled by random posts.
 *
 * The returned array is indexed by tile, left to right, and may contain holes: an
 * archive with three pictures fills the middle and its two neighbours and leaves the
 * outer tiles empty, which the fan renders as placeholders.
 */
import type { Sponsor } from "./sponsors";

export const HERO_SLOTS = 5;

/**
 * The order tiles are claimed in: middle first, then outward, left before right.
 * A pinned sponsor takes the middle, a second pin the near-left tile, and so on, and
 * a short archive fills its pictures symmetrically for the same reason.
 */
const TILE_ORDER = [2, 1, 3, 0, 4];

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
}): (HeroItem | undefined)[] {
  const random = input.random ?? Math.random;
  const fan: (HeroItem | undefined)[] = new Array(HERO_SLOTS).fill(undefined);

  input.sponsors
    .filter((s) => s.hero)
    .slice(0, HERO_SLOTS)
    .forEach((s, i) => {
      const tile = TILE_ORDER[i];
      if (tile === undefined) return;
      fan[tile] = {
        key: `sponsor-${s.name}`,
        kind: "sponsor",
        href: s.url,
        image: s.heroImage ?? s.icon,
        label: s.name,
      };
    });

  // Degraded posts have no picture to show, so they never take a tile.
  const pool = input.posts.filter((p) => p.media && !p.degraded).slice();
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const here = pool[i];
    const there = pool[j];
    if (!here || !there) continue;
    pool[i] = there;
    pool[j] = here;
  }

  const free = TILE_ORDER.filter((tile) => fan[tile] === undefined);
  pool.slice(0, free.length).forEach((p, i) => {
    const tile = free[i];
    if (tile === undefined) return;
    fan[tile] = {
      key: `post-${p.id}`,
      kind: "post",
      href: p.url,
      image: p.media?.poster ?? p.media?.src ?? "",
      label: p.authorName,
    };
  });

  return fan;
}
