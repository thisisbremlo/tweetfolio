import { afterEach, describe, expect, it, vi } from "vitest";

import { parseOgImage, screenshotFor, sponsorImage } from "@/lib/sponsor-card.server";

const page = (head: string) => `<!doctype html><html><head>${head}</head><body></body></html>`;
const origin = "https://tweetfolio.test";
const site = (html: string) => new Response(html, { headers: { "content-type": "text/html; charset=utf-8" } });
const image = () => new Response(new Uint8Array([137, 80, 78, 71]), { headers: { "content-type": "image/png" } });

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

describe("sponsorImage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const failing = async () => new Response("no", { status: 500 });

  it("draws a plate, not a cropped favicon, for a site with no card", async () => {
    vi.stubGlobal("fetch", async (input: string | URL) =>
      String(input).endsWith("/sponsors/acme.png") ? image() : failing(),
    );
    const answer = await sponsorImage({ name: "Acme Plate", url: "https://acme.test/", icon: "/sponsors/acme.png" }, origin);
    expect(answer.type).toContain("svg");
    expect(String(answer.body)).toContain("<rect");
    expect(String(answer.body)).toContain("data:image/png;base64,");
    // Minutes, not the week a real card gets: the next visitor should try again before long.
    expect(answer.maxAge).toBeLessThan(3_600);
  });

  it("falls back to initials when even the icon cannot be read", async () => {
    vi.stubGlobal("fetch", failing);
    const answer = await sponsorImage({ name: "North Star", url: "https://north.test/", icon: "/sponsors/north.png" }, origin);
    expect(String(answer.body)).toContain(">NS<");
  });

  it("does not pay for an unreadable site on every request", async () => {
    const asked: string[] = [];
    vi.stubGlobal("fetch", async (input: string | URL) => {
      asked.push(String(input));
      return failing();
    });
    const sponsor = { name: "Quiet Co", url: "https://quiet.test/", icon: "/sponsors/quiet.png" };
    const first = await sponsorImage(sponsor, origin);
    const askedOnce = asked.length;
    const second = await sponsorImage(sponsor, origin);
    expect(asked.length).toBe(askedOnce);
    expect(second).toBe(first);
  });

  it("tries again once the short memory of a miss has passed", async () => {
    let now = 1_000_000;
    vi.spyOn(Date, "now").mockImplementation(() => now);
    const asked: string[] = [];
    vi.stubGlobal("fetch", async (input: string | URL) => {
      asked.push(String(input));
      return failing();
    });
    const sponsor = { name: "Later Co", url: "https://later.test/", icon: "/sponsors/later.png" };
    await sponsorImage(sponsor, origin);
    const askedOnce = asked.length;
    now += 11 * 60_000;
    await sponsorImage(sponsor, origin);
    expect(asked.length).toBeGreaterThan(askedOnce);
  });

  it("hands out a real card's bytes and keeps them for hours", async () => {
    vi.stubGlobal("fetch", async (input: string | URL) => {
      const url = String(input);
      if (url === "https://acme.test/") return site(page('<meta property="og:image" content="https://acme.test/card.png">'));
      if (url === "https://acme.test/card.png") return image();
      return failing();
    });
    const answer = await sponsorImage({ name: "Acme Card", url: "https://acme.test/", icon: "/sponsors/acme.png" }, origin);
    expect(answer.type).toBe("image/png");
    expect(answer.body).toBeInstanceOf(ArrayBuffer);
    expect(answer.maxAge).toBeGreaterThan(86_400);
  });
});
