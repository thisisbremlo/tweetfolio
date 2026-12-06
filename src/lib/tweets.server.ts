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
  media: { type: "photo" | "video"; src: string; poster: string | null; width: number; height: number } | null;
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
const TWEET_RE = /https?:\/\/(?:www\.|mobile\.)?(?:twitter|x)\.com\/([A-Za-z0-9_]+)\/status(?:es)?\/(\d+)/;
const PAGE_SIZE = 100;
const MAX_PAGES = 10;
const CACHE_TTL_MS = 5 * 60_000;
const LOAD_CONCURRENCY = 8;
// The Notion checkbox (featured / pinned / pin) marks a post the curator wants kept in
// the hero fan; src/lib/hero.ts gives those posts a tile before the random draw.
const FEATURED_PROP_RE = /^(featured|pinned|pin)$/i;
// The owner's own copy of the post text, which the list teaser and the search read. A property
// named for it wins over any other text property in the row.
const CONTENT_PROP_RE = /^(content|text|post|post ?text|tweet|caption|body|inhalt)$/i;

type Row = { url: string; id: string; tags: string[]; category: string | null; featured: boolean; text: string };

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
  for (const [name, p] of Object.entries(props)) {
    const t = p["type"];
    let v = "";
    if (t === "url") v = (p["url"] as string | null) ?? "";
    else if (t === "title") v = richToText(p["title"]);
    else if (t === "rich_text") v = richToText(p["rich_text"]);
    else if (t === "multi_select") for (const o of (p["multi_select"] as { name: string }[]) ?? []) tags.push(o.name);
    else if (t === "select") { const s = p["select"] as { name: string } | null; if (s) category = s.name; }
    else if (t === "checkbox" && FEATURED_PROP_RE.test(name.trim())) featured = p["checkbox"] === true;
    if (!url && TWEET_RE.test(v)) url = v;
    // The link column is never the post's words, and neither is a text property that holds
    // nothing but a status URL.
    const text = v.trim();
    if ((t === "rich_text" || t === "title") && text && !TWEET_RE.test(text)) {
      if (CONTENT_PROP_RE.test(name.trim())) { if (!named) named = text; }
      else if (text.length > longest.length) longest = text;
    }
  }
  const m = url.match(TWEET_RE);
  if (!m || !m[2]) return null;
  return { url: m[0], id: m[2], tags, category, featured, text: named || longest };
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

/** A row whose preview failed still belongs in the archive; it just renders without media. */
function degradedTweet(row: Row): Tweet {
  return {
    id: row.id, url: row.url, tags: row.tags, category: row.category, featured: row.featured,
    text: row.text, authorName: "", authorHandle: "", avatar: null, date: null, media: null,
    degraded: true,
  };
}

async function loadTweet(row: Row): Promise<Tweet> {
  try {
    const r = await fetch(`https://api.fxtwitter.com/status/${row.id}`);
    if (!r.ok) return degradedTweet(row);
    const j = (await r.json()) as { tweet?: Record<string, any> };
    const t = j.tweet;
    if (!t) return degradedTweet(row);
    const v = t["media"]?.videos?.[0];
    const ph = t["media"]?.photos?.[0];
    const media: Tweet["media"] = v
      ? { type: "video", src: v.url, poster: v.thumbnail_url ?? null, width: v.width ?? 16, height: v.height ?? 9 }
      : ph
        ? { type: "photo", src: ph.url, poster: null, width: ph.width ?? 4, height: ph.height ?? 3 }
        : null;
    return {
      id: row.id, url: row.url, tags: row.tags, category: row.category, featured: row.featured,
      degraded: false, media,
      text: row.text || t["text"] || "",
      authorName: t["author"]?.name ?? "",
      authorHandle: t["author"]?.screen_name ?? "",
      avatar: t["author"]?.avatar_url ?? null,
      date: t["created_timestamp"] ? new Date(t["created_timestamp"] * 1000).toISOString() : null,
    };
  } catch {
    return degradedTweet(row);
  }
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

// The archive is public and changes at curation speed, so one instance-level copy is enough.
// Fresh hits skip Notion and fxtwitter entirely; stale hits are served while a refresh runs.
let cached: { at: number; result: TweetsResult } | null = null;
let refreshing: Promise<TweetsResult> | null = null;

function refresh(): Promise<TweetsResult> {
  if (refreshing) return refreshing;
  const run = loadArchive()
    .then((result) => {
      if (result.connected) cached = { at: Date.now(), result };
      return result;
    })
    .finally(() => { refreshing = null; });
  refreshing = run;
  return run;
}

export async function fetchTweets(): Promise<TweetsResult> {
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) return cached.result;
  if (cached) {
    void refresh().catch((e) => console.error(e));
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
