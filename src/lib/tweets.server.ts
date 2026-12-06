import {
  ARCHIVE_STALE_MS,
  ARCHIVE_TTL_MS,
  readStoredArchive,
  storeArchive,
  type StoredArchive,
} from "./archive-cache.server";
import { waitUntil } from "./bindings.server";
import { parsePreview, type Preview, type PreviewMedia } from "./preview-record";
import { TWEET_URL_RE } from "./tweet-link";

export type Tweet = {
  id: string;
  url: string;
  text: string;
  authorName: string;
  authorHandle: string;
  avatar: string | null;
  date: string | null;
  tags: string[];
  category: string | null;
  featured: boolean;
  /** True when the post is in Notion but its preview could not be resolved. */
  degraded: boolean;
  /** The first picture or clip: what the card's box is laid out for, and what a hover preview shows. */
  media: PreviewMedia | null;
  /** Every picture or clip of the post, in its own order. More than one is a carousel. */
  items: PreviewMedia[];
};

export type TweetsResult = {
  tweets: Tweet[];
  error: string | null;
  connected: boolean;
  /** True when this is the last good copy because a refresh failed. */
  stale?: boolean;
  /** ISO time the served archive was fetched, for the stale notice. */
  asOf?: string;
};

/**
 * The archive only shows visual posts: a curated link has to resolve to a photo or a
 * video. A degraded post is kept, because a failed preview draw does not mean the post
 * is text-only — it renders as "Preview unavailable" instead.
 */
export function isVisualPost(post: { media: unknown; degraded: boolean }): boolean {
  return post.media != null || post.degraded;
}

const NOTION = "https://api.notion.com/v1";
// 2025-09-03 introduced data sources: rows and their schema live on the data source, and the
// database is only the container. Queries go to /data_sources/{id}/query.
const NOTION_VERSION = "2025-09-03";

const PAGE_SIZE = 100;
const MAX_PAGES = 10;
const LOAD_CONCURRENCY = 8;
// The Notion checkbox marks a post the curator wants kept in the fan — the five tilted pictures at
// the top of the page, and the word the sponsor sheet uses for those same five slots. The older
// names stay accepted, because a row already marked that way must not lose its tile over a rename.
// src/lib/hero.ts gives those posts a tile before the random draw.
const FEATURED_PROP_RE = /^(fan|featured|pinned|pin)$/i;
// The owner's own copy of the post text, which the list teaser and the search read. A property
// named for it wins over any other text property in the row.
const CONTENT_PROP_RE = /^(content|text|post|post ?text|tweet|caption|body|inhalt)$/i;
// The column /admin writes the resolved card into. One JSON value, because the picture, its size,
// the author, the avatar and the date are one thing and five columns drift apart.
const PREVIEW_PROP_RE = /^(preview|vorschau)$/i;

type Row = {
  url: string;
  id: string;
  tags: string[];
  category: string | null;
  featured: boolean;
  text: string;
  /** The curator's own date, from a date property; it wins over the post's when it is there. */
  date: string | null;
  /** Present once the row was published: its card is then drawn without asking anyone. */
  preview: Preview | null;
};

function richToText(arr: unknown): string {
  if (!Array.isArray(arr)) return "";
  return arr.map((r) => (r as { plain_text?: string }).plain_text ?? "").join("");
}

export function rowFromPage(page: { properties?: Record<string, Record<string, unknown>> }): Row | null {
  const props = page.properties ?? {};
  let url = "";
  const tags: string[] = [];
  let category: string | null = null;
  let featured = false;
  let named = "";
  let longest = "";
  let date: string | null = null;
  let preview: Preview | null = null;
  for (const [name, p] of Object.entries(props)) {
    const t = p["type"];
    let v = "";
    if (t === "url") v = (p["url"] as string | null) ?? "";
    else if (t === "title") v = richToText(p["title"]);
    else if (t === "rich_text") v = richToText(p["rich_text"]);
    else if (t === "multi_select") for (const o of (p["multi_select"] as { name: string }[]) ?? []) tags.push(o.name);
    else if (t === "select") { const s = p["select"] as { name: string } | null; if (s) category = s.name; }
    else if (t === "checkbox" && FEATURED_PROP_RE.test(name.trim())) featured = p["checkbox"] === true;
    // A date property is the curator's say over the timeline; the post carries its own date in the
    // preview record, so this one is only read when it is filled in.
    else if (t === "date") { const d = p["date"] as { start?: string } | null; if (d?.start) date = d.start; }
    // The JSON in the preview column is data, not the post's words: read it, then skip the text
    // rules below, so a card's own JSON can never become the card's caption.
    if ((t === "rich_text" || t === "title") && PREVIEW_PROP_RE.test(name.trim())) {
      const kept = parsePreview(richToText(t === "title" ? p["title"] : p["rich_text"]));
      if (kept) {
        preview = kept;
        continue;
      }
    }
    if (!url && TWEET_URL_RE.test(v)) url = v;
    // The link column is never the post's words, and neither is a text property that holds
    // nothing but a status URL.
    const text = v.trim();
    if ((t === "rich_text" || t === "title") && text && !TWEET_URL_RE.test(text)) {
      if (CONTENT_PROP_RE.test(name.trim())) { if (!named) named = text; }
      else if (text.length > longest.length) longest = text;
    }
  }
  const m = url.match(TWEET_URL_RE);
  if (!m || !m[2]) return null;
  return { url: m[0], id: m[2], tags, category, featured, text: named || longest, preview, date };
}

async function notionRows(): Promise<Row[]> {
  // One integration secret, and the database has to be shared with that integration.
  const token = process.env["NOTION_API_KEY"];
  if (!token) throw new Error("NOT_CONNECTED");
  const headers = { Authorization: `Bearer ${token}`, "Notion-Version": NOTION_VERSION, "Content-Type": "application/json" };
  let dsId = process.env["NOTION_DATA_SOURCE_ID"];
  if (!dsId) {
    const s = await fetch(`${NOTION}/search`, { method: "POST", headers, body: JSON.stringify({ filter: { property: "object", value: "data_source" }, page_size: 20 }) });
    if (!s.ok) throw new Error(`Notion search failed [${s.status}]: ${await s.text()}`);
    const sj = (await s.json()) as { results: { id: string }[] };
    dsId = sj.results[0]?.id;
    if (!dsId) throw new Error("NO_DATABASE");
  }
  const rows: Row[] = [];
  let cursor: string | undefined;
  for (let i = 0; i < MAX_PAGES; i++) {
    const body: Record<string, unknown> = { page_size: PAGE_SIZE };
    if (cursor) body["start_cursor"] = cursor;
    const r = await fetch(`${NOTION}/data_sources/${dsId}/query`, { method: "POST", headers, body: JSON.stringify(body) });
    if (!r.ok) throw new Error(`Notion query failed [${r.status}]: ${await r.text()}`);
    const j = (await r.json()) as { results: never[]; has_more: boolean; next_cursor: string | null };
    for (const p of j.results) { const row = rowFromPage(p); if (row) rows.push(row); }
    if (!j.has_more || !j.next_cursor) break;
    cursor = j.next_cursor;
  }
  return rows;
}

/** A row without a stored card still belongs in the archive; it renders as "Preview unavailable"
 *  until /admin fills it, which is better than dropping a curated post off the wall. */
function degradedTweet(row: Row): Tweet {
  return {
    id: row.id, url: row.url, tags: row.tags, category: row.category, featured: row.featured,
    text: row.text, authorName: "", authorHandle: "", avatar: null, date: row.date, media: null, items: [],
    degraded: true,
  };
}

/** The card the row already carries: no network, no third party, nothing that can fail. */
async function loadTweet(row: Row): Promise<Tweet> {
  const preview = row.preview;
  if (!preview) return degradedTweet(row);
  return {
    id: row.id, url: row.url, tags: row.tags, category: row.category, featured: row.featured,
    degraded: false, media: preview.items[0] ?? null, items: preview.items, text: row.text,
    authorName: preview.authorName, authorHandle: preview.authorHandle,
    avatar: preview.avatar, date: row.date ?? preview.date,
  };
}

/** Resolves previews with a small worker pool so a long archive does not open hundreds of sockets at once. */
async function loadTweets(rows: Row[]): Promise<Tweet[]> {
  const out: Tweet[] = new Array(rows.length);
  let next = 0;
  const worker = async () => {
    for (;;) {
      const index = next++;
      const row = rows[index];
      if (!row) return;
      out[index] = await loadTweet(row);
    }
  };
  await Promise.all(Array.from({ length: Math.min(LOAD_CONCURRENCY, rows.length) }, worker));
  return out.filter((t): t is Tweet => Boolean(t));
}

async function loadArchive(): Promise<TweetsResult> {
  try {
    const rows = await notionRows();
    // Only posts that resolved to a photo or a video belong in the archive.
    const tweets = (await loadTweets(rows)).filter(isVisualPost);
    return { tweets, error: null, connected: true };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error(msg);
    if (msg === "NOT_CONNECTED") return { tweets: [], error: null, connected: false };
    if (msg === "NO_DATABASE") return { tweets: [], error: "No Notion database is shared with the app yet.", connected: true };
    return { tweets: [], error: "Couldn't load posts from Notion right now.", connected: true };
  }
}

// The archive is public and changes at curation speed. Two copies are kept: this instance's
// memory for the hot path, and one in KV (src/lib/archive-cache.server.ts) so a fresh
// instance does not pay for the Notion walk and every fxtwitter request again.
let cached: StoredArchive | null = null;
let refreshing: Promise<TweetsResult> | null = null;

function refresh(): Promise<TweetsResult> {
  if (refreshing) return refreshing;
  const run = loadArchive()
    .then((result) => {
      // Only a real archive is worth keeping: an error page must not replace the copy that
      // still renders, here or in KV.
      if (result.connected && !result.error) {
        const entry: StoredArchive = { at: Date.now(), result };
        cached = entry;
        storeArchive(entry);
      }
      return result;
    })
    .finally(() => { refreshing = null; });
  refreshing = run;
  return run;
}

/** Answers now, refreshes behind the response (`waitUntil`, so the host keeps it alive). */
function revalidate(): void {
  waitUntil(refresh().catch((error) => console.error(error)));
}

export async function fetchTweets(): Promise<TweetsResult> {
  const now = Date.now();
  if (cached && now - cached.at < ARCHIVE_TTL_MS) return cached.result;

  // A cold instance starts here. The copy the last refresh stored in KV is good enough to
  // answer with, so the very first reader never waits for Notion and fxtwitter.
  const stored = await readStoredArchive();
  if (stored) {
    if (!cached || stored.at > cached.at) cached = stored;
    if (now - stored.at < ARCHIVE_TTL_MS) return stored.result;
    // Stale-while-revalidate: answer from the copy, replace it behind the response. A copy
    // this old is not just waiting for a refresh, so it is announced in the page.
    revalidate();
    return now - stored.at < ARCHIVE_STALE_MS
      ? stored.result
      : { ...stored.result, stale: true, asOf: new Date(stored.at).toISOString() };
  }

  if (cached) {
    revalidate();
    return cached.result;
  }

  const fresh = await refresh();
  // A refresh never overwrites a good copy, so a cold start that fails can still fall
  // back to it: an archive one refresh old beats an empty page. peekArchive re-reads the
  // module copy rather than the narrowed local, which is null after the cold start.
  const fallback = peekArchive();
  if (fresh.error && fallback) {
    return { ...fallback.result, stale: true, asOf: new Date(fallback.at).toISOString() };
  }
  return fresh;
}

/** Cached copy for tests and diagnostics; a stale read says how old it is. */
export function peekArchive(): { at: number; result: TweetsResult } | null {
  return cached ? { at: cached.at, result: cached.result } : null;
}
