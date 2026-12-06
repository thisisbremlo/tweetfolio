import { FACTS_REVIEWED, GROUNDING_PATH } from "@/lib/site-facts";

/*
 * The two files a crawler reads before it reads the site. Both are served from the address the
 * request arrived at rather than from a written-down one: the site is not published under a decided
 * origin yet, and a sitemap or a Sitemap: line naming the wrong host is worse than none — the whole
 * point of these files is that they are true.
 */

/** Every address a reader can land on. Filters, searches and views are these pages with a query
 *  string, so they are not listed separately. */
export const SITEMAP_PATHS = ["/", GROUNDING_PATH] as const;

const escape = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const origin = (value: string) => value.replace(/\/+$/, "");

/** The sitemap, with the facts page dated to the day a person last checked it. The archive has no
 *  date of its own that a crawler could use, and a made-up lastmod is a lie a crawler learns to
 *  ignore. */
export function sitemapXml(base: string): string {
  const url = (path: string) => escape(`${origin(base)}${path}`);
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    `  <url><loc>${url("/")}</loc></url>`,
    `  <url><loc>${url(GROUNDING_PATH)}</loc><lastmod>${FACTS_REVIEWED}</lastmod></url>`,
    "</urlset>",
    "",
  ].join("\n");
}

/** Everything on the site is public, so the rules are one allow — plus the line that tells a
 *  crawler where the sitemap is, which has to be an absolute address. */
export function robotsTxt(base: string): string {
  return [
    "# Everything is public, including the site facts.",
    "User-agent: Googlebot",
    "Allow: /",
    "",
    "User-agent: Bingbot",
    "Allow: /",
    "",
    "User-agent: Twitterbot",
    "Allow: /",
    "",
    "User-agent: facebookexternalhit",
    "Allow: /",
    "",
    "User-agent: *",
    "Allow: /",
    "",
    `Sitemap: ${origin(base)}/sitemap.xml`,
    "",
  ].join("\n");
}
