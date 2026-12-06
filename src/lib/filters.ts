export type View = "grid" | "list";
export type Search = { tag?: string; cat?: string; q?: string; view?: View };

const MAX_QUERY_LENGTH = 120;

export function readString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/** Drops empty and default values so a filtered view keeps a short, shareable URL. */
export function cleanSearch(search: Search): Search {
  const out: Search = {};
  if (search.tag && search.tag !== "All") out.tag = search.tag;
  if (search.cat && search.cat !== "All") out.cat = search.cat;
  if (search.q) out.q = search.q;
  if (search.view === "list") out.view = "list";
  return out;
}

/** Turns raw route params into the filter schema, discarding anything off-schema. */
export function parseSearch(raw: Record<string, unknown>): Search {
  return cleanSearch({
    tag: readString(raw["tag"]),
    cat: readString(raw["cat"]),
    q: readString(raw["q"]).slice(0, MAX_QUERY_LENGTH),
    view: raw["view"] === "list" ? "list" : "grid",
  });
}

const POST_HOST_RE = /^(?:[a-z0-9-]+\.)?(?:x|twitter)\.com$/i;
const POST_PATH_RE = /\/status\/\d+/;

/** True only for an http(s) link to an actual X/Twitter post. */
export function isPostLink(value: string): boolean {
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "https:" && url.protocol !== "http:") return false;
    return POST_HOST_RE.test(url.hostname) && POST_PATH_RE.test(url.pathname);
  } catch {
    return false;
  }
}

export type SearchablePost = {
  text: string;
  authorName: string;
  authorHandle: string;
  tags: string[];
  category: string | null;
};

const COMBINING_MARKS = /\p{Diacritic}/gu;

function normalize(value: string): string {
  return value.toLowerCase().normalize("NFD").replace(COMBINING_MARKS, "");
}

/** Words of a query, ignoring case, accents and a leading @ or #. */
export function queryTokens(query: string): string[] {
  return normalize(query)
    .split(/\s+/)
    .map((token) => token.replace(/^[@#]+/, ""))
    .filter(Boolean);
}

/** Everything a card does not print: full post text, both name forms, tags and category. */
export function postHaystack(post: SearchablePost): string {
  return normalize(
    [post.text, post.authorName, post.authorHandle, post.tags.join(" "), post.category ?? ""].join(" "),
  );
}

/** True when every word of the query appears somewhere in the post. */
export function matchesPost(query: string, post: SearchablePost): boolean {
  const tokens = queryTokens(query);
  if (tokens.length === 0) return true;
  const haystack = postHaystack(post);
  return tokens.every((token) => haystack.includes(token));
}

/**
 * A short window of the post text around the earliest matched word, so a card can
 * show why it came back. Falls back to the start of the text when nothing matches.
 */
export function matchSnippet(text: string, query: string, maxLength = 140): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= maxLength) return clean;

  const haystack = clean.toLowerCase();
  let at = -1;
  for (const token of queryTokens(query)) {
    const index = haystack.indexOf(token);
    if (index !== -1 && (at === -1 || index < at)) at = index;
  }

  const start = at === -1 ? 0 : Math.max(0, Math.min(at - Math.floor(maxLength / 3), clean.length - maxLength));
  const end = start + maxLength;
  return `${start > 0 ? "…" : ""}${clean.slice(start, end).trim()}${end < clean.length ? "…" : ""}`;
}

export type SnippetPart = { text: string; match: boolean };

/**
 * The snippet split into runs, with the words the query matched flagged so the card
 * can bold them. Matching here is case-insensitive only: an accent-insensitive match
 * still renders, just without the highlight.
 */
export function highlightSnippet(text: string, query: string, maxLength = 140): SnippetPart[] {
  const snippet = matchSnippet(text, query, maxLength);
  if (!snippet) return [];

  const tokens = queryTokens(query);
  if (tokens.length === 0) return [{ text: snippet, match: false }];

  const haystack = snippet.toLowerCase();
  const ranges: { start: number; end: number }[] = [];
  for (const token of tokens) {
    let from = 0;
    for (;;) {
      const index = haystack.indexOf(token, from);
      if (index === -1) break;
      ranges.push({ start: index, end: index + token.length });
      from = index + token.length;
    }
  }
  if (ranges.length === 0) return [{ text: snippet, match: false }];

  ranges.sort((a, b) => a.start - b.start || a.end - b.end);
  const merged: { start: number; end: number }[] = [];
  for (const range of ranges) {
    const last = merged.at(-1);
    if (last && range.start <= last.end) last.end = Math.max(last.end, range.end);
    else merged.push({ ...range });
  }

  const parts: SnippetPart[] = [];
  let cursor = 0;
  for (const { start, end } of merged) {
    if (start > cursor) parts.push({ text: snippet.slice(cursor, start), match: false });
    parts.push({ text: snippet.slice(start, end), match: true });
    cursor = end;
  }
  if (cursor < snippet.length) parts.push({ text: snippet.slice(cursor), match: false });
  return parts;
}

/**
 * The archive only shows visual posts: a curated link has to resolve to a photo or
 * a video. A degraded post is kept, because a failed preview draw does not mean the
 * post is text-only — it renders as "Preview unavailable" instead.
 */
export function isVisualPost(post: { media: unknown; degraded: boolean }): boolean {
  return post.media != null || post.degraded;
}
