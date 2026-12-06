import { describe, expect, it } from "vitest";

import { parseOgImage, screenshotFor } from "@/lib/sponsor-card.server";

const page = (head: string) => `<!doctype html><html><head>${head}</head><body></body></html>`;

describe("parseOgImage", () => {
  it("reads the card a page publishes for link previews", () => {
    const html = page('<meta property="og:image" content="https://cdn.example.com/card.png">');
    expect(parseOgImage(html, "https://example.com/")).toBe("https://cdn.example.com/card.png");
  });

  it("resolves a relative card against the page's own address", () => {
    const html = page('<meta property="og:image" content="/social/card.jpg">');
    expect(parseOgImage(html, "https://example.com/pricing")).toBe("https://example.com/social/card.jpg");
  });

  it("accepts name= as well as property=, and the :url spelling", () => {
    expect(parseOgImage(page('<meta name="og:image" content="https://a.example/1.png">'), "https://a.example/")).toBe(
      "https://a.example/1.png",
    );
    expect(
      parseOgImage(page('<meta property="og:image:url" content="https://a.example/2.png">'), "https://a.example/"),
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
    expect(parseOgImage(page('<meta property="og:image" content="javascript:alert(1)">'), "https://a.example/")).toBeNull();
  });
});

describe("screenshotFor", () => {
  it("asks for a 16:9 shot of the site's first screen", () => {
    expect(screenshotFor("https://lunicons.app/")).toBe(
      "https://image.thum.io/get/width/1200/crop/675/noanimate/https://lunicons.app/",
    );
  });

  it("keeps the page the sponsor actually linked to", () => {
    expect(screenshotFor("https://lunicons.app/pricing")).toContain("/https://lunicons.app/pricing");
  });

  it("refuses an address a renderer could not open", () => {
    expect(screenshotFor("lunicons.app")).toBeNull();
    expect(screenshotFor("javascript:alert(1)")).toBeNull();
  });
});
