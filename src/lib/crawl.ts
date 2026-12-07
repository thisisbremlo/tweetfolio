import { LEGAL_PAGES, LEGAL_UPDATED } from "@/lib/legal";
import { FACTS_REVIEWED, GROUNDING_PATH } from "@/lib/site-facts";

/*
 * The two files a crawler reads before it reads the site. Both are served from the address the
 * request arrived at rather than from a written-down one: the site is not published under a decided
 * origin yet, and a sitemap or a Sitemap: line naming the wrong host is worse than none — the whole
 * point of these files is that they are true.
 */

/** Every address a reader can land on: the archive, then every page the legal sheet links to.
 *  Filters, searches and views are these pages with a query string, so they are not listed
 *  separately. */
export const SITEMAP_PATHS = ["/", ...LEGAL_PAGES.map((page) => page.path)];

const escape = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const origin = (value: string) => value.replace(/\/+$/, "");

/** The sitemap, with every page dated to the day a person last read it against the site: the facts
 *  page to its own review, each policy to the legal review. The archive has no date a crawler could
 *  use, and a made-up lastmod is a lie a crawler learns to ignore. The publishing page is absent on
 *  purpose: it is sign-in only, and a sitemap is a list of what anyone may read. */
export function sitemapXml(base: string): string {
  const url = (path: string) => escape(`${origin(base)}${path}`);
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    `  <url><loc>${url("/")}</loc></url>`,
    ...LEGAL_PAGES.map((page) => {
      const lastmod = page.path === GROUNDING_PATH ? FACTS_REVIEWED : LEGAL_UPDATED;
      return `  <url><loc>${url(page.path)}</loc><lastmod>${lastmod}</lastmod></url>`;
    }),
    "</urlset>",
    "",
  ].join("\n");
}

/** What the site grants an automated reader, in the Content Signals vocabulary
 *  (contentsignals.org): a search index and an answer quoting the page are the point of a site
 *  that writes a fact sheet for machines, while training a model on other people's posts is not
 *  the publisher's to grant. */
const CONTENT_SIGNAL = "Content-Signal: ai-train=no, search=yes, ai-input=yes";

/** Everything on the site is public, so the rules are one allow for every crawler — which is what
 *  `*` means: a named group would say the same words again — plus the line that tells a crawler
 *  where the sitemap is, which has to be an absolute address. */
export function robotsTxt(base: string): string {
  return [
    "# Every page is readable without an account, including the site facts.",
    "User-agent: *",
    "Allow: /",
    CONTENT_SIGNAL,
    "",
    `Sitemap: ${origin(base)}/sitemap.xml`,
    "",
  ].join("\n");
}
