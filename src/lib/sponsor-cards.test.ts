import { existsSync } from "node:fs";
import { join } from "node:path";
import process from "node:process";

import { describe, expect, it } from "vitest";

import { parseOgImage } from "@/lib/sponsor-cards";
import { SPONSOR_CARDS } from "@/lib/sponsor-cards.gen";

// Vitest runs from the project root, which is where the public folder sits.
const root = process.cwd();

const page = (head: string) => `<!doctype html><html><head>${head}</head><body></body></html>`;

describe("parseOgImage", () => {
  it("reads the card a page publishes for link previews", () => {
    const html = page('<meta property="og:image" content="https://cdn.example.com/card.png">');
    expect(parseOgImage(html, "https://example.com/")).toBe("https://cdn.example.com/card.png");
  });

  it("resolves a relative card against the page's own address", () => {
    const html = page('<meta property="og:image" content="/social/card.jpg">');
    expect(parseOgImage(html, "https://example.com/pricing")).toBe(
      "https://example.com/social/card.jpg",
    );
  });

  it("accepts name= as well as property=, and the :url spelling", () => {
    expect(
      parseOgImage(
        page('<meta name="og:image" content="https://a.example/1.png">'),
        "https://a.example/",
      ),
    ).toBe("https://a.example/1.png");
    expect(
      parseOgImage(
        page('<meta property="og:image:url" content="https://a.example/2.png">'),
        "https://a.example/",
      ),
    ).toBe("https://a.example/2.png");
  });

  it("does not mistake the other preview tags for the card", () => {
    const html = page(
      '<meta name="twitter:image" content="https://a.example/twitter.png">' +
        '<meta property="og:title" content="Not a picture">' +
        '<meta property="og:image" content="">',
    );
    expect(parseOgImage(html, "https://a.example/")).toBeNull();
  });

  it("returns null rather than failing on a page with no card", () => {
    expect(parseOgImage(page("<title>No card here</title>"), "https://a.example/")).toBeNull();
    expect(parseOgImage("", "https://a.example/")).toBeNull();
  });

  it("ignores a card that is not an http address", () => {
    expect(
      parseOgImage(
        page('<meta property="og:image" content="javascript:alert(1)">'),
        "https://a.example/",
      ),
    ).toBeNull();
  });
});

// The manifest is committed and the cards are files beside it: a run that wrote one without the
// other ships a broken <img>, and nothing else would notice until a reader saw the tile.
describe("the card manifest", () => {
  it("names only pictures that are in public/sponsors", () => {
    const missing = Object.entries(SPONSOR_CARDS)
      .filter(([, card]) => !existsSync(join(root, "public", card.src)))
      .map(([slug]) => slug);
    expect(missing).toEqual([]);
  });

  it("keeps every card under the sponsors folder", () => {
    expect(
      Object.values(SPONSOR_CARDS).filter((card) => !card.src.startsWith("/sponsors/")),
    ).toEqual([]);
  });
});
