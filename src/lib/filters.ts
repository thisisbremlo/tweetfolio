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
