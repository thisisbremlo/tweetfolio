import { describe, expect, it } from "vitest";

import { buildHero, HERO_SLOTS, HERO_SLOT_ORDER, type HeroPost } from "@/lib/hero";
import type { Sponsor } from "@/lib/sponsors";

function post(n: number, overrides: Partial<HeroPost> = {}): HeroPost {
  return {
    id: String(n),
    url: `https://x.com/studio/status/${n}`,
    authorName: `Studio ${n}`,
    degraded: false,
    media: { src: `https://img/${n}.jpg`, poster: null },
    ...overrides,
  };
}

const posts = [1, 2, 3, 4, 5, 6].map((n) => post(n));

/** A deterministic stand-in for Math.random. */
function sequence(values: number[]) {
  let i = 0;
  return () => values[i++ % values.length] ?? 0;
}

const sponsor: Sponsor = {
  name: "Lunicons",
  tagline: "2,400+ SVG icons",
  url: "https://lunicons.app/",
  icon: "/sponsors/lunicons.png",
};

describe("buildHero", () => {
  it("fills the fan with posts that have a picture", () => {
    const hero = buildHero({ posts, sponsors: [] });
    expect(hero).toHaveLength(HERO_SLOTS);
    expect(hero.every((h) => h.kind === "post")).toBe(true);
    expect(new Set(hero.map((h) => h.key)).size).toBe(HERO_SLOTS);
  });

  it("ignores text-only and degraded posts", () => {
    const mixed = [post(1), post(2, { media: null }), post(3, { degraded: true })];
    const hero = buildHero({ posts: mixed, sponsors: [] });
    expect(hero).toHaveLength(1);
    expect(hero.at(0)?.key).toBe("post-1");
  });

  it("shows a different fan for a different roll of the dice", () => {
    const first = buildHero({ posts, sponsors: [], random: sequence([0.1, 0.9, 0.35, 0.7, 0.2]) });
    const second = buildHero({ posts, sponsors: [], random: sequence([0.8, 0.05, 0.6, 0.15, 0.95]) });
    expect(first.map((h) => h.key)).not.toEqual(second.map((h) => h.key));
  });

  it("draws the same fan twice from the same roll", () => {
    const a = buildHero({ posts, sponsors: [], random: sequence([0.3, 0.6, 0.1, 0.9, 0.45]) });
    const b = buildHero({ posts, sponsors: [], random: sequence([0.3, 0.6, 0.1, 0.9, 0.45]) });
    expect(a).toEqual(b);
  });

  it("keeps the pinned sponsor at the index the fan renders in its centre", () => {
    expect(HERO_SLOT_ORDER[2]).toBe(0);
  });

  it("pins a sponsor into the first, middle slot", () => {
    const hero = buildHero({ posts, sponsors: [{ ...sponsor, hero: true }] });
    expect(hero).toHaveLength(HERO_SLOTS);
    expect(hero[0]).toMatchObject({ kind: "sponsor", href: sponsor.url, image: sponsor.icon, label: sponsor.name });
    expect(hero.slice(1).every((h) => h.kind === "post")).toBe(true);
  });

  it("uses a sponsor's own artwork when it has one", () => {
    const hero = buildHero({ posts, sponsors: [{ ...sponsor, hero: true, heroImage: "/sponsors/hero.jpg" }] });
    expect(hero.at(0)?.image).toBe("/sponsors/hero.jpg");
  });

  it("leaves sponsors out of the fan unless they are marked hero", () => {
    const hero = buildHero({ posts, sponsors: [sponsor] });
    expect(hero.every((h) => h.kind === "post")).toBe(true);
  });

  it("does not overflow when pinned sponsors fill the fan", () => {
    const sponsors = Array.from({ length: 7 }, (_, i) => ({ ...sponsor, name: `S${i}`, hero: true }));
    const hero = buildHero({ posts, sponsors });
    expect(hero).toHaveLength(HERO_SLOTS);
    expect(hero.every((h) => h.kind === "sponsor")).toBe(true);
  });

  it("uses a video's poster frame when it has one", () => {
    const hero = buildHero({
      posts: [post(1, { media: { src: "https://video/1.mp4", poster: "https://img/poster.jpg" } })],
      sponsors: [],
    });
    expect(hero.at(0)?.image).toBe("https://img/poster.jpg");
  });

  it("renders nothing when the archive is empty", () => {
    expect(buildHero({ posts: [], sponsors: [] })).toEqual([]);
  });
});
