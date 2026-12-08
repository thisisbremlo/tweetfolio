export type View = "grid" | "list";
export type Sort = "newest" | "oldest" | "author-az" | "author-za" | "featured" | "trending";

/** Every order a URL may carry. The curator's own order is the absence of one, not a value. */
const SORTS: readonly string[] = [
  "newest",
  "oldest",
  "author-az",
  "author-za",
  "featured",
  "trending",
];

const isSort = (value: unknown): value is Sort =>
  typeof value === "string" && SORTS.includes(value);
import { parseShelf, shelfParam } from "./shelf";

export type Search = {
  tag?: string;
  cat?: string;
  q?: string;
  view?: View;
  shelf?: string;
  author?: string;
  sort?: Sort;
};

/** How much of a query is read at all. Long enough for a paragraph, short enough to rank. */
export const MAX_QUERY_LENGTH = 120;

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
  // The curator's own order is the default, so it never needs to be in the URL.
  if (isSort(search.sort)) out.sort = search.sort;
  const author = cleanAuthor(search.author ?? "");
  if (author) out.author = author;
  const shelf = parseShelf(search.shelf);
  if (shelf.length > 0) out.shelf = shelfParam(shelf);
  return out;
}

/** Turns raw route params into the filter schema, discarding anything off-schema. */
export function parseSearch(raw: Record<string, unknown>): Search {
  const parsed: Search = cleanSearch({
    tag: readString(raw["tag"]),
    cat: readString(raw["cat"]),
    q: readString(raw["q"]).slice(0, MAX_QUERY_LENGTH),
    view: raw["view"] === "list" ? "list" : "grid",
    shelf: readString(raw["shelf"]),
    author: readString(raw["author"]),
  });
  if (isSort(raw["sort"])) parsed.sort = raw["sort"];
  return parsed;
}

/** What the search bar's order control offers: the default first, then the two ways through the
 *  timeline, the two ways through the names, and the two marks the curator keeps. */
export const SORT_OPTIONS: { value: Sort | "curated"; label: string }[] = [
  { value: "curated", label: "Created order" },
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
  { value: "author-az", label: "Author A–Z" },
  { value: "author-za", label: "Author Z–A" },
  { value: "featured", label: "Featured first" },
  { value: "trending", label: "Trending first" },
];

/** Handles match without the @ people type along with them. */
export function cleanAuthor(value: string): string {
  return value.trim().replace(/^@+/, "").slice(0, 40);
}

/** True when the post is by `author`, or when nobody is being filtered out. */
export function matchesAuthor(post: { authorHandle: string }, author: string): boolean {
  const wanted = cleanAuthor(author).toLowerCase();
  if (!wanted) return true;
  return post.authorHandle.toLowerCase() === wanted;
}

export type SortablePost = {
  id: string;
  date: string | null;
  authorName?: string;
  featured?: boolean;
};

/** Names sort the way people read them, not the way bytes compare: case and accents ignored. */
const NAME_ORDER = new Intl.Collator("en", { sensitivity: "base", numeric: true });

/**
 * A post without a date has no place on a timeline, so it goes last whichever way the timeline
 * runs — at the top of "Oldest first" it would read as the oldest post in the archive.
 */
function byDate<T extends SortablePost>(direction: 1 | -1) {
  return (a: T, b: T): number => {
    const left = a.date ?? "";
    const right = b.date ?? "";
    if (!left || !right) return left ? -1 : right ? 1 : 0;
    return direction * left.localeCompare(right);
  };
}

/** The same rule for names: a post whose author we could not read from Notion goes last. */
function byAuthor<T extends SortablePost>(direction: 1 | -1) {
  return (a: T, b: T): number => {
    const left = (a.authorName ?? "").trim();
    const right = (b.authorName ?? "").trim();
    if (!left || !right) return left ? -1 : right ? 1 : 0;
    return direction * NAME_ORDER.compare(left, right);
  };
}

/**
 * Reorders the archive. Timeline and name orders end with the undated or unnamed posts; the two
 * curator's marks — featured, trending — lift their group to the top and leave everything else
 * in creation order. Ties keep their creation order too, because a stable sort leaves them alone.
 * Without a sort the archive keeps that creation order, which is why it is in the menu as one.
 */
export function orderPosts<T extends SortablePost>(
  posts: T[],
  sort: Sort | undefined,
  trending: ReadonlySet<string>,
): T[] {
  if (sort === "newest") return [...posts].sort(byDate(-1));
  if (sort === "oldest") return [...posts].sort(byDate(1));
  if (sort === "author-az") return [...posts].sort(byAuthor(1));
  if (sort === "author-za") return [...posts].sort(byAuthor(-1));
  if (sort === "trending") {
    return [
      ...posts.filter((post) => trending.has(post.id)),
      ...posts.filter((post) => !trending.has(post.id)),
    ];
  }
  if (sort === "featured") {
    return [
      ...posts.filter((post) => post.featured === true),
      ...posts.filter((post) => post.featured !== true),
    ];
  }
  return posts;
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

/**
 * Words of a query, ignoring case, accents, a leading @ or # and the punctuation people
 * paste along with a handle ("@figma," should be "@figma").
 */
export function queryTokens(query: string): string[] {
  return normalize(query)
    .split(/\s+/)
    .map((token) => token.replace(/^[@#]+/, "").replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ""))
    .filter(Boolean);
}

/** Everything a card does not print: full post text, both name forms, tags and category. */
export function postHaystack(post: SearchablePost): string {
  return normalize(
    [post.text, post.authorName, post.authorHandle, post.tags.join(" "), post.category ?? ""].join(
      " ",
    ),
  );
}

/** True when `token` starts a word in `haystack`, not just sits inside one. */
function startsWord(haystack: string, token: string): boolean {
  return haystack.startsWith(token) || haystack.includes(` ${token}`);
}

/**
 * One edit apart: a dropped, doubled, swapped or mistyped letter. Transpositions count as
 * one, because that is how people actually typo a name.
 */
export function nearWord(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  let i = 0;
  while (i < short.length && short[i] === long[i]) i += 1;
  if (i === short.length) return long.length - short.length <= 1;
  if (short.slice(i + 1) === long.slice(i + 1)) return true;
  if (short.slice(i) === long.slice(i + 1)) return true;
  return (
    short[i] === long[i + 1] && short[i + 1] === long[i] && short.slice(i + 2) === long.slice(i + 2)
  );
}

/** Cheapest possible test first; the word-by-word comparison only runs on a miss. */
function containsWord(haystack: string, token: string): boolean {
  if (haystack.includes(token)) return true;
  if (token.length < 5) return false;
  for (const word of haystack.split(/[^\p{L}\p{N}]+/u)) {
    if (word.length >= 4 && nearWord(token, word)) return true;
  }
  return false;
}

/**
 * How well a post answers a query, 0 when it does not answer it at all. A word in the
 * author name or handle counts for more than one buried in the post text, and starting a
 * word counts for more than appearing mid-word, so "fig" puts Figma above a post that
 * happens to contain "config".
 */
export function scorePost(query: string, post: SearchablePost): number {
  const tokens = queryTokens(query);
  if (tokens.length === 0) return 0;
  const text = normalize(post.text);
  const name = normalize(post.authorName);
  const handle = normalize(post.authorHandle);
  const tags = normalize(post.tags.join(" "));
  const category = normalize(post.category ?? "");

  let score = 0;
  for (const token of tokens) {
    let best = 0;
    if (startsWord(name, token)) best = 6;
    else if (handle.includes(token)) best = 5;
    else if (startsWord(tags, token) || startsWord(category, token)) best = 4;
    else if (startsWord(text, token)) best = 3;
    else if (text.includes(token)) best = 2;
    else if (containsWord(text, token) || containsWord(name, token) || containsWord(handle, token))
      best = 1;
    if (best === 0) return 0;
    score += best;
  }
  if (tokens.length > 1 && text.includes(tokens.join(" "))) score += 2;
  return score;
}

/** True when the post answers every word of the query. */
export function matchesPost(query: string, post: SearchablePost): boolean {
  if (queryTokens(query).length === 0) return true;
  return scorePost(query, post) > 0;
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

  const start =
    at === -1 ? 0 : Math.max(0, Math.min(at - Math.floor(maxLength / 3), clean.length - maxLength));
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
