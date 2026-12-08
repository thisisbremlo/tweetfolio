/*
 * The site's search, for the reader that asks for it instead of crawling.
 *
 * Keyword only, on the ranking the archive already uses (scorePost): the same words that sort the
 * wall sort the answer here, so an agent and a reader are not told two different things about
 * what the archive contains. No index and no embeddings — the archive is read from its cache, and
 * the site's own pages come from the list the legal sheet is built from.
 *
 * Every surface that names the endpoint reads the constants below: the four head tags, the
 * front-matter on every markdown page, and the answer itself. A site that advertises its search
 * three ways must advertise the same search three times.
 */
import { LEGAL_PAGES } from "./legal";
import { matchSnippet, parseSearch, scorePost, type SearchablePost } from "./filters";
import { conditional, weakEtag } from "./http-cache";
import { SITE_URL } from "./seo";

/** Where an agent asks this site a question. */
export const SEARCH_PATH = "/.well-known/search";

/** The page that documents the endpoint, for a reader or an agent that wants the whole contract. */
export const SEARCH_DOC_PATH = "/search-api";

export const SEARCH_DOC_DESCRIPTION =
  "The search endpoint of tweetfolio: how to ask with GET or QUERY, what the Markdown answer contains, and which statuses and limits apply.";

export const SEARCH_INSTRUCTIONS =
  "Use this search API to find relevant content across this site with keywords or natural-language queries, instead of crawling individual pages. Results are returned in Markdown.";

/** The endpoint's own page: the whole contract in one place, written for a reader and served as
 *  Markdown to an agent, rather than an agent having to infer it from a skill file. */
export const SEARCH_DOCUMENTATION = `${SITE_URL}${SEARCH_DOC_PATH}`;

/* The skill file still exists and still says how to read the site; the `agent:documentation`
 * entry points at the manual, which is the page that answers "how do I call this". */

/** The literal `{query}` placeholder is what the convention asks for: the agent substitutes it. */
export const SEARCH_ENDPOINT = `${SITE_URL}${SEARCH_PATH}?q={query}`;

/** The four `<meta>` entries, for the head of every HTML page. */
export function agentSearchMeta() {
  return [
    { name: "agent:instructions", content: SEARCH_INSTRUCTIONS },
    { name: "agent:endpoint", content: SEARCH_ENDPOINT },
    { name: "agent:method", content: "GET" },
    { name: "agent:documentation", content: SEARCH_DOCUMENTATION },
  ];
}

/**
 * The same four entries as YAML front-matter, because the markdown answer is where an agent reads
 * a page and should be told the same thing it would have read in the head. `JSON.stringify` quotes
 * the strings: a URL with `{` in it is not valid plain YAML, and an instruction is a sentence.
 */
export function agentFrontMatter(): string {
  return [
    "---",
    "agent:",
    `  instructions: ${JSON.stringify(SEARCH_INSTRUCTIONS)}`,
    `  endpoint: ${JSON.stringify(SEARCH_ENDPOINT)}`,
    '  method: "GET"',
    `  documentation: ${JSON.stringify(SEARCH_DOCUMENTATION)}`,
    "---",
    "",
    "",
  ].join("\n");
}

/** A post as the endpoint needs it: everything the archive search reads, plus where it lives. */
export type ArchivePost = SearchablePost & {
  id: string;
  url: string;
  date: string | null;
};

type Hit = { line: string; score: number };

const MAX_POSTS = 8;
const MAX_PAGES = 3;

/** A body larger than this is not a query. Generous for a paragraph, far short of an upload. */
export const MAX_QUERY_BODY = 8 * 1024;

/** A minute's allowance for one address. Each search is cheap; a loop is not. */
export const SEARCH_LIMIT = 30;

const DAY = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

/** Markdown breaks a link label at `[` or `]`, and a post may well contain one. */
const label = (text: string) => text.replace(/[[\]]/g, (bracket) => (bracket === "[" ? "(" : ")"));

const quoted = (query: string) => query.replace(/"/g, '\\"');

function day(value: string | null): string {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : DAY.format(date);
}

/**
 * Where a hit points: the post's own card in the archive, filtered by the same words, so the
 * answer stays on this site instead of sending the reader to X for a second we cannot render.
 * The card keeps the original status link, which is where the post actually lives.
 */
function cardLink(post: ArchivePost, query: string, origin: string): string {
  return `${origin}/?q=${encodeURIComponent(query)}#post-${post.id}`;
}

/**
 * One line per post: the words that made it match first, then who wrote it, when, and the marks
 * the curator gave it. The snippet is the archive's own window around the match, so the answer
 * says why the post came back rather than making the agent fetch it to find out.
 */
function postLine(post: ArchivePost, snippet: string, query: string, origin: string): string {
  const facts = [
    `@${post.authorHandle}`,
    day(post.date),
    post.category ?? "",
    post.tags.join(", "),
  ].filter(Boolean);
  return `- [${label(snippet)}](${cardLink(post, query, origin)}) — ${facts.join(" · ")} · [original](${post.url})`;
}

function rankPosts(query: string, posts: readonly ArchivePost[]): ArchivePost[] {
  return posts
    .map((post) => ({ post, score: scorePost(query, post) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_POSTS)
    .map((entry) => entry.post);
}

/** The site's pages a search can answer with: the legal sheets and the endpoint's own page. */
type SearchablePage = { path: string; label: string; description: string };

const SEARCH_PAGES: readonly SearchablePage[] = [
  ...LEGAL_PAGES,
  { path: SEARCH_DOC_PATH, label: "Search API", description: SEARCH_DOC_DESCRIPTION },
];

/** The site's own pages, matched the way a card is: the title counts for more than the summary. */
function rankPages(query: string, origin: string): Hit[] {
  return SEARCH_PAGES.map((page) => {
    const score = scorePost(query, {
      text: page.description,
      authorName: page.label,
      authorHandle: "",
      tags: [],
      category: null,
    });
    return { score, line: `- [${label(page.label)}](${origin}${page.path}) — ${page.description}` };
  })
    .filter((hit) => hit.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_PAGES);
}

/** The archive's read time, as the answer states it. */
const STAMP = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC",
});

/** How old the answer is: a fact the cards cannot carry and an engine should not have to guess. */
function freshness(asOf: string | undefined): string[] {
  if (!asOf) return [];
  const date = new Date(asOf);
  if (Number.isNaN(date.getTime())) return [];
  return ["", `_The archive was last read ${STAMP.format(date)} UTC._`];
}

const COUNT_WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];

const count = (value: number, singular: string, plural: string): string =>
  `${value < 10 ? COUNT_WORDS[value] : value} ${value === 1 ? singular : plural}`;

/**
 * The answer as Markdown. A hit answers with its line; a query nobody matches says so plainly and
 * points at the two pages that describe the site, rather than returning an empty document.
 */
export function searchMarkdown(
  query: string,
  posts: readonly ArchivePost[],
  pages: readonly Hit[],
  origin: string,
  asOf?: string,
): string {
  const lines = [`# Search results for: "${quoted(query)}"`, ""];
  if (posts.length === 0 && pages.length === 0) {
    lines.push(
      `Nothing on this site matches those words. The archive is at ${origin}/ and the site facts at ${origin}/grounding.`,
      ...freshness(asOf),
    );
    return `${lines.join("\n")}\n`;
  }
  lines.push(
    `${count(posts.length, "post", "posts")} and ${count(pages.length, "page", "pages")} match.`,
  );
  if (posts.length > 0) {
    lines.push(
      "",
      "Each post links to its card in the archive, and the card links to the original status on X.",
      "",
      "## Posts",
      "",
      ...posts.map((post) => postLine(post, matchSnippet(post.text, query), query, origin)),
    );
  }
  if (pages.length > 0) {
    lines.push("", "## Pages", "", ...pages.map((page) => page.line));
  }
  lines.push(...freshness(asOf));
  return `${lines.join("\n")}\n`;
}

/** What the endpoint says about itself on every answer, including the ones that say no. */
const SHARED_HEADERS = {
  "access-control-allow-origin": "*",
  "access-control-expose-headers": "accept-query, x-markdown-tokens, etag",
  allow: "GET, HEAD, QUERY, OPTIONS",
} as const;

/**
 * The Markdown answer's headers: the form, the query the endpoint accepts, the estimate the
 * convention carries, and a tag to ask again with. A 400 carries the form too — it is still the
 * endpoint saying what it is — but never a cache instruction that would let a shared cache keep a
 * mistake for a minute.
 */
const markdownHeaders = (body: string, cache = "public, max-age=60"): HeadersInit => ({
  ...SHARED_HEADERS,
  "content-type": "text/markdown; charset=utf-8",
  "accept-query": "?q={query}",
  "cache-control": cache,
  "x-markdown-tokens": String(Math.ceil(body.length / 4)),
  etag: weakEtag(body),
});

/**
 * The preflight a browser-based tool sends before its `QUERY`. No credentials, no cookies: the
 * endpoint is public and read-only, so the widest origin is the honest one.
 */
export function searchOptions(): Response {
  return new Response(null, {
    status: 204,
    headers: {
      ...SHARED_HEADERS,
      "access-control-allow-methods": "GET, HEAD, QUERY, OPTIONS",
      "access-control-allow-headers": "content-type, accept, if-none-match",
      "access-control-max-age": "86400",
    },
  });
}

/** A body that is not a query. Answered rather than read, so a mistake costs nothing. */
export function searchBodyTooLong(): Response {
  const body = `# Search body too long\n\nSend at most ${MAX_QUERY_BODY} bytes, as plain text or as {"q": "your words"}.\n`;
  return new Response(body, { status: 413, headers: markdownHeaders(body, "no-store") });
}

/** One address asking faster than the archive can answer it. */
export function searchBusy(): Response {
  const body = `# Too many searches\n\nWait a minute, then ask again: ${SEARCH_PATH}?q=your words.\n`;
  return new Response(body, {
    status: 429,
    headers: { ...markdownHeaders(body, "no-store"), "retry-after": "60" },
  });
}

/**
 * The endpoint's answer. A query is required: the site is small, and "everything" is the archive
 * at `/`, so an empty `q` is a mistake worth a status rather than a dump.
 */
export function searchResponse(
  query: string,
  posts: readonly ArchivePost[],
  origin: string,
  asOf?: string,
): Response {
  if (!query) {
    const body = `# Search needs a query\n\nAsk ${SEARCH_PATH}?q=your words, for example ${SEARCH_PATH}?q=motion%20design.\n`;
    return new Response(body, { status: 400, headers: markdownHeaders(body, "no-store") });
  }
  const body = searchMarkdown(
    query,
    rankPosts(query, posts),
    rankPages(query, origin),
    origin,
    asOf,
  );
  return new Response(body, { status: 200, headers: markdownHeaders(body) });
}

/**
 * The search text a `QUERY` request carries: its body as plain text, or a JSON object with a `q`
 * field. A JSON body without that field, or one that will not parse, is no query at all — the
 * endpoint says so rather than searching for the word "undefined".
 */
export function queryFromBody(body: string, contentType: string | null): string {
  if (!(contentType ?? "").toLowerCase().includes("application/json")) return body;
  try {
    const payload: unknown = JSON.parse(body);
    const value = (payload as { q?: unknown } | null)?.["q"];
    return typeof value === "string" ? value : "";
  } catch {
    return "";
  }
}

/** What the endpoint needs from the archive: the posts, and when the copy was read. */
export type ArchiveSnapshot = { posts: readonly ArchivePost[]; asOf?: string | undefined };

/**
 * One endpoint, two ways in: `GET` puts the query in the address, `QUERY` puts it in the body, as
 * the convention's other half asks. Both go through the archive's own parser and end in the same
 * answer, so the two cannot drift. The archive is loaded only once there is something to search
 * for, and the loader is passed in so a test can answer without Notion.
 */
export async function answerSearch(
  request: Request,
  loadArchive: () => Promise<ArchiveSnapshot>,
): Promise<Response> {
  const url = new URL(request.url);
  let raw: string;
  if (request.method === "QUERY") {
    /* The declared size is the guard that keeps a body from being read at all; the length of what
     * arrived is the second, cheap check for a host that sent none. */
    if (Number(request.headers.get("content-length") ?? "0") > MAX_QUERY_BODY)
      return searchBodyTooLong();
    const body = await request.text();
    if (body.length > MAX_QUERY_BODY) return searchBodyTooLong();
    raw = queryFromBody(body, request.headers.get("content-type"));
  } else {
    raw = url.searchParams.get("q") ?? "";
  }
  const query = parseSearch({ q: raw }).q ?? "";
  const snapshot = query ? await loadArchive() : { posts: [] };
  const answer = searchResponse(query, snapshot.posts, url.origin, snapshot.asOf);
  return conditional(answer, request);
}
