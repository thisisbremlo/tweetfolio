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
  media: { type: "photo" | "video"; src: string; poster: string | null; width: number; height: number } | null;
};

export type TweetsResult = { tweets: Tweet[]; error: string | null; connected: boolean };

const GATEWAY = "https://connector-gateway.lovable.dev/notion/v1";
const TWEET_RE = /https?:\/\/(?:www\.|mobile\.)?(?:twitter|x)\.com\/([A-Za-z0-9_]+)\/status(?:es)?\/(\d+)/;

type Row = { url: string; id: string; tags: string[]; category: string | null };

function richToText(arr: unknown): string {
  if (!Array.isArray(arr)) return "";
  return arr.map((r) => (r as { plain_text?: string }).plain_text ?? "").join("");
}

function rowFromPage(page: { properties?: Record<string, Record<string, unknown>> }): Row | null {
  const props = page.properties ?? {};
  let url = "";
  const tags: string[] = [];
  let category: string | null = null;
  for (const p of Object.values(props)) {
    const t = p["type"];
    let v = "";
    if (t === "url") v = (p["url"] as string | null) ?? "";
    else if (t === "title") v = richToText(p["title"]);
    else if (t === "rich_text") v = richToText(p["rich_text"]);
    else if (t === "multi_select") for (const o of (p["multi_select"] as { name: string }[]) ?? []) tags.push(o.name);
    else if (t === "select") { const s = p["select"] as { name: string } | null; if (s) category = s.name; }
    if (!url && TWEET_RE.test(v)) url = v;
  }
  const m = url.match(TWEET_RE);
  if (!m || !m[2]) return null;
  return { url: m[0], id: m[2], tags, category };
}

async function notionRows(): Promise<Row[]> {
  const lk = process.env["LOVABLE_API_KEY"];
  const nk = process.env["NOTION_API_KEY"];
  if (!lk || !nk) throw new Error("NOT_CONNECTED");
  const headers = { Authorization: `Bearer ${lk}`, "X-Connection-Api-Key": nk, "Notion-Version": "2025-09-03", "Content-Type": "application/json" };
  let dsId = process.env["NOTION_DATA_SOURCE_ID"];
  if (!dsId) {
    const s = await fetch(`${GATEWAY}/search`, { method: "POST", headers, body: JSON.stringify({ filter: { property: "object", value: "data_source" }, page_size: 20 }) });
    if (!s.ok) throw new Error(`Notion search failed [${s.status}]: ${await s.text()}`);
    const sj = (await s.json()) as { results: { id: string }[] };
    dsId = sj.results[0]?.id;
    if (!dsId) throw new Error("NO_DATABASE");
  }
  const rows: Row[] = [];
  let cursor: string | undefined;
  for (let i = 0; i < 10; i++) {
    const body: Record<string, unknown> = { page_size: 100 };
    if (cursor) body["start_cursor"] = cursor;
    const r = await fetch(`${GATEWAY}/data_sources/${dsId}/query`, { method: "POST", headers, body: JSON.stringify(body) });
    if (!r.ok) throw new Error(`Notion query failed [${r.status}]: ${await r.text()}`);
    const j = (await r.json()) as { results: never[]; has_more: boolean; next_cursor: string | null };
    for (const p of j.results) { const row = rowFromPage(p); if (row) rows.push(row); }
    if (!j.has_more || !j.next_cursor) break;
    cursor = j.next_cursor;
  }
  return rows;
}

async function loadTweet(row: Row): Promise<Tweet | null> {
  try {
    const r = await fetch(`https://api.fxtwitter.com/status/${row.id}`);
    if (!r.ok) return null;
    const j = (await r.json()) as { tweet?: Record<string, any> };
    const t = j.tweet;
    if (!t) return null;
    const v = t["media"]?.videos?.[0];
    const ph = t["media"]?.photos?.[0];
    const media: Tweet["media"] = v
      ? { type: "video", src: v.url, poster: v.thumbnail_url ?? null, width: v.width ?? 16, height: v.height ?? 9 }
      : ph
        ? { type: "photo", src: ph.url, poster: null, width: ph.width ?? 4, height: ph.height ?? 3 }
        : null;
    return {
      id: row.id, url: row.url, tags: row.tags, category: row.category, media,
      text: t["text"] ?? "",
      authorName: t["author"]?.name ?? "",
      authorHandle: t["author"]?.screen_name ?? "",
      avatar: t["author"]?.avatar_url ?? null,
      date: t["created_timestamp"] ? new Date(t["created_timestamp"] * 1000).toISOString() : null,
    };
  } catch {
    return null;
  }
}

export async function fetchTweets(): Promise<TweetsResult> {
  try {
    const rows = await notionRows();
    const tweets = (await Promise.all(rows.slice(0, 200).map(loadTweet))).filter((t): t is Tweet => t !== null);
    return { tweets, error: null, connected: true };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error(msg);
    if (msg === "NOT_CONNECTED") return { tweets: [], error: null, connected: false };
    if (msg === "NO_DATABASE") return { tweets: [], error: "No Notion database is shared with the app yet.", connected: true };
    return { tweets: [], error: "Couldn't load posts from Notion right now.", connected: true };
  }
}
