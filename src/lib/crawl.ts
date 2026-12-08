import { SKILL_PATH } from "@/lib/agent-skills";
import { EMBED_PATH, OEMBED_PATH } from "@/lib/embed";
import { FEED_PATH } from "@/lib/feed";
import { LEGAL_PAGES, LEGAL_UPDATED } from "@/lib/legal";
import { SITE_DESCRIPTION, SITE_NAME } from "@/lib/seo";
import { FACTS_REVIEWED, GROUNDING_PATH, SITE_PUBLISHER_SKILLS } from "@/lib/site-facts";
import { SEARCH_DOC_PATH, SEARCH_PATH } from "@/lib/site-search";

/*
 * The two files a crawler reads before it reads the site. Both are served from the address the
 * request arrived at rather than from a written-down one: the site is not published under a decided
 * origin yet, and a sitemap or a Sitemap: line naming the wrong host is worse than none — the whole
 * point of these files is that they are true.
 */

/** Every address a reader can land on: the archive, then every page the legal sheet links to.
 *  Filters, searches and views are these pages with a query string, so they are not listed
 *  separately. */
export const SITEMAP_PATHS = ["/", ...LEGAL_PAGES.map((page) => page.path), SEARCH_DOC_PATH];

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
    /* The endpoint's manual is a page like any other, but it is not a legal one: it carries no
       review date, because it changes with the endpoint rather than with a reading of it. */
    `  <url><loc>${url(SEARCH_DOC_PATH)}</loc></url>`,
    "</urlset>",
    "",
  ].join("\n");
}

/**
 * The site in one file, for the tools that read `llms.txt` before they read anything else. It is
 * the same map the skill file draws — archive, search, facts, sitemap, what is not offered — in
 * the flat shape the convention asks for. Every address in it is one the site really answers.
 */
export function llmsTxt(base: string): string {
  const url = (path: string) => `${origin(base)}${path}`;
  return [
    `# ${SITE_NAME}`,
    "",
    `> ${SITE_DESCRIPTION}`,
    "",
    `${url("/")} is a curated archive: every card is a post published on X by someone else, kept`,
    "with its picture or clip, its author and its date. One designer chooses what joins it, so it is",
    "a selection rather than a feed.",
    "",
    "## Reading it",
    "",
    `- [The archive](${url("/")}): every card. Filters live in the query string: \`q\`, \`cat\`,`,
    "  `tag`, `author`, `sort`, `view`.",
    `- [Search](${url(SEARCH_PATH)}?q={query}): keyword search across the posts and the site's`,
    "  pages, answered in Markdown. The same request works as `QUERY` with the words in the body.",
    `- [Search API](${url(SEARCH_DOC_PATH)}): both methods, every status, the limits.`,
    `- [Embed](${url(EMBED_PATH)}/{post id}): one card as a page of its own, with no application`,
    "  script — what another site puts in an iframe.",
    `- [oEmbed](${url(OEMBED_PATH)}?url={card address}): the same card as oEmbed JSON: the`,
    "  iframe, its size and the author. The original X link works here too.",
    /* The craft as the fact sheet states it: the first skill is the building, the rest are the
     * finding of it. A reader that opens only this file still learns what the publisher does. */
    `- [Site facts](${url(GROUNDING_PATH)}): who publishes the site — a UX/UI designer who builds`,
    `  websites in ${SITE_PUBLISHER_SKILLS[0]} and works on being found through`,
    `  ${SITE_PUBLISHER_SKILLS.slice(1).join(" and ")}. It says what the site is and what it is not.`,
    `- [Feed](${url(FEED_PATH)}): the newest posts as RSS, for a reader that would rather`,
    "  subscribe than visit.",
    `- [Skill](${url(SKILL_PATH)}): how an agent should read this site.`,
    `- [Sitemap](${url("/sitemap.xml")}).`,
    `- [robots.txt](${url("/robots.txt")}): Content Signals — search and AI input are welcome,`,
    "  training a model on the archive is not.",
    "",
    "## Reading a page as Markdown",
    "",
    "Send `Accept: text/markdown` to any page and it answers as Markdown, with `x-markdown-tokens`",
    "and an `ETag`; send the tag back as `If-None-Match` for a `304` when nothing changed.",
    "",
    "## What it is not",
    "",
    "No account and no live timeline. Two machine interfaces: the search endpoint and oEmbed.",
    "Posts stay on X: every card links to the original status. The feed lists the newest of them",
    "by date.",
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
