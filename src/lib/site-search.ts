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
import { SITE_NAME, SITE_URL } from "./seo";

/** Where an agent asks this site a question. */
export const SEARCH_PATH = "/.well-known/search";

export const SEARCH_INSTRUCTIONS =
  "Use this search API to find relevant content across this site with keywords or natural-language queries, instead of crawling individual pages. Results are returned in Markdown.";

/** The site's own skill file: the one page that says how to read this site, so the place to send
 *  an agent that wants to know more about the endpoint. */
export const SEARCH_DOCUMENTATION = `${SITE_URL}/.well-known/agent-skills/${SITE_NAME}/SKILL.md`;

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
 * One line per post: the words that made it match first, then who wrote it, when, and the marks
 * the curator gave it. The snippet is the archive's own window around the match, so the answer
 * says why the post came back rather than making the agent fetch it to find out.
 */
function postLine(post: ArchivePost, snippet: string): string {
  const facts = [
    `@${post.authorHandle}`,
    day(post.date),
    post.category ?? "",
    post.tags.join(", "),
  ].filter(Boolean);
  return `- [${label(snippet)}](${post.url}) — ${facts.join(" · ")}`;
}

function rankPosts(query: string, posts: readonly ArchivePost[]): ArchivePost[] {
  return posts
    .map((post) => ({ post, score: scorePost(query, post) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_POSTS)
    .map((entry) => entry.post);
}

/** The site's own pages, matched the way a card is: the title counts for more than the summary. */
function rankPages(query: string, origin: string): Hit[] {
  return LEGAL_PAGES.map((page) => {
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
): string {
  const lines = [`# Search results for: "${quoted(query)}"`, ""];
  if (posts.length === 0 && pages.length === 0) {
    lines.push(
      `Nothing on this site matches those words. The archive is at ${origin}/ and the site facts at ${origin}/grounding.`,
    );
    return `${lines.join("\n")}\n`;
  }
  lines.push(
    `${count(posts.length, "post", "posts")} and ${count(pages.length, "page", "pages")} match.`,
  );
  if (posts.length > 0) {
    lines.push(
      "",
      "## Posts",
      "",
      ...posts.map((post) => postLine(post, matchSnippet(post.text, query))),
    );
  }
  if (pages.length > 0) {
    lines.push("", "## Pages", "", ...pages.map((page) => page.line));
  }
  return `${lines.join("\n")}\n`;
}

/** The Markdown answer's headers: the form, the query the endpoint accepts, and the estimate the
 *  convention carries. A 400 carries the form too — it is still the endpoint saying what it is. */
const markdownHeaders = (body: string): HeadersInit => ({
  "content-type": "text/markdown; charset=utf-8",
  "accept-query": "?q={query}",
  "cache-control": "public, max-age=60",
  "x-markdown-tokens": String(Math.ceil(body.length / 4)),
});

/**
 * The endpoint's answer. A query is required: the site is small, and "everything" is the archive
 * at `/`, so an empty `q` is a mistake worth a status rather than a dump.
 */
export function searchResponse(
  query: string,
  posts: readonly ArchivePost[],
  origin: string,
): Response {
  if (!query) {
    const body = `# Search needs a query\n\nAsk ${SEARCH_PATH}?q=your words, for example ${SEARCH_PATH}?q=motion%20design.\n`;
    return new Response(body, { status: 400, headers: markdownHeaders(body) });
  }
  const body = searchMarkdown(query, rankPosts(query, posts), rankPages(query, origin), origin);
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

/**
 * One endpoint, two ways in: `GET` puts the query in the address, `QUERY` puts it in the body, as
 * the convention's other half asks. Both go through the archive's own parser and end in the same
 * answer, so the two cannot drift. The archive is loaded only once there is something to search
 * for, and the loader is passed in so a test can answer without Notion.
 */
export async function answerSearch(
  request: Request,
  loadPosts: () => Promise<readonly ArchivePost[]>,
): Promise<Response> {
  const url = new URL(request.url);
  const raw =
    request.method === "QUERY"
      ? queryFromBody(await request.text(), request.headers.get("content-type"))
      : (url.searchParams.get("q") ?? "");
  const query = parseSearch({ q: raw }).q ?? "";
  const posts = query ? await loadPosts() : [];
  return searchResponse(query, posts, url.origin);
}
