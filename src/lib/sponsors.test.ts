import { describe, expect, it } from "vitest";

import { sponsorCard, sponsorHref, type Sponsor } from "@/lib/sponsors";

const sponsor = (url: string, name = "Lunicons"): Sponsor => ({
  name,
  tagline: "Icons for your next project",
  url,
  icon: "/sponsors/lunicons.png",
});

const params = (href: string) => new URL(href).searchParams;

describe("sponsorCard", () => {
  it("hands over the snapshot the script wrote", () => {
    expect(sponsorCard(sponsor("https://lunicons.app/"))?.src).toMatch(
      /^\/sponsors\/.+\.(png|jpg|webp|gif|svg)$/,
    );
  });

  it("has nothing for a sponsor no card was found for", () => {
    expect(sponsorCard(sponsor("https://example.com", "Nobody"))).toBeNull();
  });
});

describe("sponsorHref", () => {
  it("tags the source, medium, campaign and the slot it was clicked in", () => {
    const p = params(sponsorHref(sponsor("https://lunicons.app/"), "intro"));
    expect(p.get("utm_source")).toBe("tweetfolio");
    expect(p.get("utm_medium")).toBe("sponsor");
    expect(p.get("utm_campaign")).toBe("lunicons");
    expect(p.get("utm_content")).toBe("intro");
  });

  it("reports each placement separately", () => {
    const slots = ["hero", "intro", "grid"] as const;
    const tags = slots.map((slot) =>
      params(sponsorHref(sponsor("https://lunicons.app/"), slot)).get("utm_content"),
    );
    expect(tags).toEqual(["hero", "intro", "grid"]);
  });

  it("slugs a multi-word name", () => {
    expect(
      params(sponsorHref(sponsor("https://example.com", "Acme Design Co."), "grid")).get(
        "utm_campaign",
      ),
    ).toBe("acme-design-co");
  });

  it("keeps the sponsor's own path, query and hash", () => {
    const url = sponsorHref(sponsor("https://lunicons.app/icons?ref=promo#pricing"), "hero");
    const parsed = new URL(url);
    expect(parsed.pathname).toBe("/icons");
    expect(parsed.searchParams.get("ref")).toBe("promo");
    expect(parsed.hash).toBe("#pricing");
  });

  it("returns the raw url when it cannot be parsed, rather than dropping the link", () => {
    expect(sponsorHref(sponsor("lunicons.app"), "grid")).toBe("lunicons.app");
  });
});
