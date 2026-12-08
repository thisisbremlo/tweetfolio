import { SITE_DESCRIPTION, SITE_NAME } from "./seo";

/**
 * The archive as a feed, for a reader who would rather subscribe than visit.
 *
 * An item is a card: the title names the author and the first words of the post, the link
 * points at the card in the wall, and the card leads on to X. Nothing is fetched here — the
 * feed is drawn from the same cached archive the page reads, so subscribing costs the site
 * nothing it does not already pay.
 */
export const FEED_PATH = "/feed.xml";

/** Enough for a reader to catch up, short enough that the file stays a few kilobytes. */
export const FEED_SIZE = 40;

export type FeedPost = {
  id: string;
  text: string;
  authorName: string;
  authorHandle: string;
  date: string | null;
};

const XML_ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&apos;",
};

const xml = (value: string) => value.replace(/[&<>"']/g, (char) => XML_ESCAPES[char] ?? char);

/** A title is one line: newlines in a post would split it in the reader's list. */
const oneLine = (value: string) => value.replace(/\s+/g, " ").trim();

function clip(value: string, max: number): string {
  const text = oneLine(value);
  return text.length <= max ? text : `${text.slice(0, max - 1).trimEnd()}…`;
}

/** RFC 822, the date form RSS asks for; null when the post carries no date to state. */
function rfc822(value: string | null | undefined): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toUTCString();
}

/**
 * The feed. Newest first, undated posts last — a post with no date cannot claim to be the
 * newest — and no more than `FEED_SIZE` items. Every address is absolute, because a feed is
 * read outside the site that made it.
 */
export function feedXml(base: string, posts: readonly FeedPost[], asOf?: string): string {
  const origin = base.replace(/\/+$/, "");
  const ordered = [...posts]
    .sort((a, b) => {
      if (!a.date && !b.date) return 0;
      if (!a.date) return 1;
      if (!b.date) return -1;
      return b.date.localeCompare(a.date);
    })
    .slice(0, FEED_SIZE);

  const built = rfc822(asOf) ?? new Date().toUTCString();

  const items = ordered.map((post) => {
    const link = `${origin}/#post-${post.id}`;
    const title = post.authorName
      ? `${post.authorName}: ${clip(post.text, 70)}`
      : clip(post.text, 70) || "A post on tweetfolio";
    const published = rfc822(post.date);
    return [
      "    <item>",
      `      <title>${xml(title)}</title>`,
      `      <link>${xml(link)}</link>`,
      `      <guid isPermaLink="false">${xml(link)}</guid>`,
      ...(published ? [`      <pubDate>${published}</pubDate>`] : []),
      `      <description>${xml(post.text)}${
        post.authorHandle ? ` — @${xml(post.authorHandle)}` : ""
      }</description>`,
      "    </item>",
    ].join("\n");
  });

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    "  <channel>",
    `    <title>${xml(`${SITE_NAME} — new posts`)}</title>`,
    `    <link>${xml(`${origin}/`)}</link>`,
    `    <atom:link href="${xml(`${origin}${FEED_PATH}`)}" rel="self" type="application/rss+xml"/>`,
    `    <description>${xml(SITE_DESCRIPTION)}</description>`,
    "    <language>en</language>",
    `    <lastBuildDate>${built}</lastBuildDate>`,
    ...items,
    "  </channel>",
    "</rss>",
    "",
  ].join("\n");
}
