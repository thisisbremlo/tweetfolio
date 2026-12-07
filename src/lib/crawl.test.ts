import { describe, expect, it } from "vitest";

import { SITEMAP_PATHS, robotsTxt, sitemapXml } from "@/lib/crawl";
import { LEGAL_PAGES, LEGAL_UPDATED } from "@/lib/legal";
import { FACTS_REVIEWED, GROUNDING_PATH } from "@/lib/site-facts";

describe("the crawl files", () => {
  it("lists every page a reader can land on, and nothing else", () => {
    const xml = sitemapXml("https://example.test");

    expect(xml).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">');
    expect(xml).toContain("<loc>https://example.test/</loc>");
    expect(xml).toContain(`<loc>https://example.test${GROUNDING_PATH}</loc>`);
    expect([...xml.matchAll(/<loc>/g)]).toHaveLength(SITEMAP_PATHS.length);
  });

  it("dates every page a person reviewed, and invents no date for the archive", () => {
    const xml = sitemapXml("https://example.test");

    expect(xml).toContain(`<lastmod>${FACTS_REVIEWED}</lastmod>`);
    expect(xml).toContain(`<lastmod>${LEGAL_UPDATED}</lastmod>`);
    /* One date per page the legal sheet lists, and none on the archive, which has no date a
       crawler could use. */
    expect([...xml.matchAll(/<lastmod>/g)]).toHaveLength(LEGAL_PAGES.length);
    expect(xml).toContain("<loc>https://example.test/</loc></url>");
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

  it("declares what it grants an AI crawler", () => {
    expect(robotsTxt("https://example.test")).toContain(
      "Content-Signal: ai-train=no, search=yes, ai-input=yes",
    );
  });
});
