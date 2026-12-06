import { describe, expect, it } from "vitest";

import { SITEMAP_PATHS, robotsTxt, sitemapXml } from "@/lib/crawl";
import { FACTS_REVIEWED, GROUNDING_PATH } from "@/lib/site-facts";

describe("the crawl files", () => {
  it("lists the two pages a reader can land on, and nothing else", () => {
    const xml = sitemapXml("https://example.test");

    expect(xml).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">');
    expect(xml).toContain("<loc>https://example.test/</loc>");
    expect(xml).toContain(`<loc>https://example.test${GROUNDING_PATH}</loc>`);
    expect([...xml.matchAll(/<loc>/g)]).toHaveLength(SITEMAP_PATHS.length);
  });

  it("dates the facts page to the day a person reviewed it, and invents no date for the archive", () => {
    const xml = sitemapXml("https://example.test");

    expect(xml).toContain(`<lastmod>${FACTS_REVIEWED}</lastmod>`);
    expect([...xml.matchAll(/<lastmod>/g)]).toHaveLength(1);
  });

  it("takes the host from the request, so a preview is described correctly", () => {
    // Trailing slashes would produce //grounding and //sitemap.xml.
    expect(sitemapXml("http://localhost:3000/")).toContain(
      "<loc>http://localhost:3000/grounding</loc>",
    );
    expect(robotsTxt("http://localhost:3000/")).toContain(
      "Sitemap: http://localhost:3000/sitemap.xml",
    );
  });

  it("allows every crawler and points it at the sitemap", () => {
    const txt = robotsTxt("https://example.test");

    expect(txt).toContain("User-agent: *");
    expect(txt).toContain("Allow: /");
    expect(txt.trimEnd().endsWith("Sitemap: https://example.test/sitemap.xml")).toBe(true);
  });
});
