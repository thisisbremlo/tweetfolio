/**
 * One Twitter link in, one published card out.
 *
 * What happens when the owner pastes a link on /admin:
 *
 *   1. the public preview endpoint says what the post holds (one request);
 *   2. its picture or clip is downloaded once, so the reader never asks X's CDN for it;
 *   3. the file is committed under `media/<author>/<post>/` (src/lib/media-path.ts) and served
 *      from jsDelivr — a URL that is ours, that
 *      survives the post being deleted on X, and that no third party can rate-limit;
 *   4. the row is created in Notion with that URL inside its `Preview` column.
 *
 * From then on the site draws the card from the row and makes no request to anyone. That is what
 * lets the archive hold hundreds of posts on a free plan: the old design resolved every preview on
 * every refresh, which cost one request per post per five minutes.
 *
 * jsDelivr refuses files above 20 MB, and so does this: a clip that size is reported back to the
 * owner instead of being half-published.
 */
import { mediaFile, mediaFolder } from "./media-path";
import { previewFromTweet, serializePreview, type Preview } from "./preview-record";
import { statusId } from "./tweet-link";

const FX = "https://api.fxtwitter.com/status/";
const NOTION = "https://api.notion.com/v1";
// 2025-09-03 moved rows and schema onto the data source; the database is only the container.
const NOTION_VERSION = "2025-09-03";
const REPO = "thisisbremlo/tweetfolio";
const BRANCH = "main";
const CDN = "https://cdn.jsdelivr.net/gh";
const MAX_BYTES = 20 * 1024 * 1024;
const TIMEOUT_MS = 30_000;
const PREVIEW_PROP_RE = /^(preview|vorschau)$/i;

export type Published = {
  id: string;
  link: string;
  media: "photo" | "video";
  files: string[];
  pageId: string;
};

function env(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

function base64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunk) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunk));
  }
  return btoa(binary);
}

const EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "video/mp4": "mp4",
  "video/quicktime": "mov",
};

async function tweet(id: string): Promise<Record<string, any>> {
  const response = await fetch(`${FX}${id}`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!response.ok) throw new Error(`the preview endpoint answered ${response.status}`);
  const payload = (await response.json()) as { tweet?: Record<string, any> };
  if (!payload.tweet) throw new Error("the post could not be read");
  return payload.tweet;
}

/** The file, its type, and whether it is small enough to host. */
async function download(url: string): Promise<{ bytes: Uint8Array; extension: string }> {
  const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!response.ok) throw new Error(`the media answered ${response.status}`);
  const declared = Number(response.headers.get("content-length") ?? 0);
  if (declared > MAX_BYTES) {
    throw new Error(`the file is ${(declared / 1048576).toFixed(1)} MB; jsDelivr takes at most 20 MB`);
  }
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.length > MAX_BYTES) {
    throw new Error(`the file is ${(bytes.length / 1048576).toFixed(1)} MB; jsDelivr takes at most 20 MB`);
  }
  const type = (response.headers.get("content-type") ?? "").split(";")[0]?.trim().toLowerCase() ?? "";
  const extension = EXTENSIONS[type];
  if (!extension) throw new Error(`the media is ${type || "of no known type"}, which is not hostable`);
  return { bytes, extension };
}

/**
 * Commits the file under the post's own folder (src/lib/media-path.ts) and answers with the URL it
 * is served at. The name carries a hash of the file, so a re-download never overwrites a picture
 * another row points at, and a URL that never existed cannot be stale in jsDelivr's cache.
 */
async function host(
  source: string,
  folder: string,
  role: "photo" | "video" | "poster",
): Promise<{ url: string; path: string }> {
  const { bytes, extension } = await download(source);
  const fingerprint = [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes.slice(0, 65536)))]
    .slice(0, 4)
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
  const path = mediaFile(folder, role, fingerprint, extension);
  const response = await fetch(`https://api.github.com/repos/${REPO}/contents/${path}`, {
    method: "PUT",
    headers: {
      authorization: `Bearer ${env("GITHUB_TOKEN")}`,
      accept: "application/vnd.github+json",
      "content-type": "application/json",
      "user-agent": "tweetfolio",
    },
    body: JSON.stringify({ message: `Add media for ${path}`, content: base64(bytes), branch: BRANCH }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(`GitHub refused the upload of ${path} (${response.status}): ${(await response.text()).slice(0, 200)}`);
  }
  return { url: `${CDN}/${REPO}@${BRANCH}/${path}`, path };
}

async function notion(path: string, init: RequestInit = {}): Promise<any> {
  const response = await fetch(`${NOTION}${path}`, {
    ...init,
    headers: {
      authorization: `Bearer ${env("NOTION_API_KEY")}`,
      "notion-version": NOTION_VERSION,
      "content-type": "application/json",
      ...(init.headers ?? {}),
    },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const body = await response.text();
  if (!response.ok) throw new Error(`Notion answered ${response.status}: ${body.slice(0, 300)}`);
  return body ? JSON.parse(body) : {};
}

export type DataSource = {
  id: string;
  databaseId?: string | undefined;
  title?: string | undefined;
  link?: string | undefined;
  preview?: string | undefined;
};

/** The data source plus the three columns the pipeline writes into, found by type. */
export async function dataSource(): Promise<DataSource> {
  let id = process.env["NOTION_DATA_SOURCE_ID"];
  if (!id) {
    const search = await notion("/search", {
      method: "POST",
      body: JSON.stringify({ filter: { property: "object", value: "data_source" }, page_size: 20 }),
    });
    id = search.results?.[0]?.id;
    if (!id) throw new Error("No data source is shared with the integration.");
  }
  const schema = await notion(`/data_sources/${id}`);
  const properties = (schema.properties ?? {}) as Record<string, { type?: string }>;
  const ofType = (type: string) => Object.entries(properties).find(([, value]) => value.type === type)?.[0];
  const named = Object.entries(properties).find(([key, value]) => PREVIEW_PROP_RE.test(key.trim()) && value.type === "rich_text")?.[0];
  const source: DataSource = {
    id,
    databaseId: schema.parent?.database_id,
    title: ofType("title"),
    link: ofType("url"),
    preview: named,
  };
  if (!source.title) throw new Error("The data source has no title property, so a row cannot be named.");
  if (!source.link) throw new Error("The data source has no URL property to keep the post link in.");
  if (!source.preview) {
    throw new Error(`Add a text property named "Preview" to the data source; that is where the card is kept.`);
  }
  return source;
}

/** Resolves a link into a hosted preview. No Notion, no page — just the card. */
export async function resolvePreview(
  link: string,
): Promise<{ id: string; link: string; preview: Preview; text: string }> {
  const id = statusId(link);
  if (!id) throw new Error("That is not a link to a post on X.");
  const payload = await tweet(id);
  const preview = previewFromTweet(payload);
  if (!preview) throw new Error("That post has no picture or clip, so there is no card to draw.");

  // One folder per author, one per post inside it: a designer with forty posts keeps forty
  // folders instead of forty files in one directory, and nothing can land on someone else's.
  const folder = mediaFolder(preview.authorHandle, id);
  if (preview.media.type === "video") {
    const clip = await host(preview.media.src, folder, "video");
    const poster = preview.media.poster ? await host(preview.media.poster, folder, "poster") : null;
    preview.media.src = clip.url;
    preview.media.poster = poster?.url ?? null;
  } else {
    const photo = await host(preview.media.src, folder, "photo");
    preview.media.src = photo.url;
  }

  const handle = preview.authorHandle;
  return {
    id,
    link: handle ? `https://x.com/${handle}/status/${id}` : link,
    preview,
    text: String(payload["text"] ?? ""),
  };
}

function previewProperty(content: string): Record<string, unknown> {
  return { rich_text: [{ type: "text", text: { content: content.slice(0, 1900) } }] };
}

/** Creates the row the archive will read. */
export async function publish(link: string): Promise<Published> {
  const source = await dataSource();
  const resolved = await resolvePreview(link);
  const page = await notion("/pages", {
    method: "POST",
    body: JSON.stringify({
      parent: source.databaseId
        ? { type: "data_source_id", data_source_id: source.id, database_id: source.databaseId }
        : { type: "data_source_id", data_source_id: source.id },
      properties: {
        [source.title as string]: { title: [{ type: "text", text: { content: resolved.text.slice(0, 1900) } }] },
        [source.link as string]: { url: resolved.link },
        [source.preview as string]: previewProperty(serializePreview(resolved.preview)),
      },
    }),
  });
  return {
    id: resolved.id,
    link: resolved.link,
    media: resolved.preview.media.type,
    files: resolved.preview.media.poster
      ? [resolved.preview.media.src, resolved.preview.media.poster]
      : [resolved.preview.media.src],
    pageId: page.id,
  };
}

export type Pending = { pageId: string; id: string; link: string };

/** Rows that have a link but no card yet — what the fill button works through. */
export async function pendingRows(limit: number): Promise<Pending[]> {
  const source = await dataSource();
  const out: Pending[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < 10 && out.length < limit; page++) {
    const body: Record<string, unknown> = { page_size: 100 };
    if (cursor) body["start_cursor"] = cursor;
    const result = await notion(`/data_sources/${source.id}/query`, { method: "POST", body: JSON.stringify(body) });
    for (const item of result.results ?? []) {
      const properties = item.properties ?? {};
      const preview = properties[source.preview as string]?.rich_text ?? [];
      if (Array.isArray(preview) && preview.length > 0) continue;
      let link = "";
      for (const value of Object.values(properties) as Record<string, any>[]) {
        if (value?.["type"] === "url" && typeof value["url"] === "string") link = value["url"];
      }
      const id = link ? statusId(link) : null;
      if (!id) continue;
      out.push({ pageId: item.id, id, link });
      if (out.length >= limit) break;
    }
    if (!result.has_more || !result.next_cursor) break;
    cursor = result.next_cursor;
  }
  return out;
}

/** Writes the card onto a row that already exists, leaving everything else on it alone. */
export async function fillPreview(row: Pending): Promise<void> {
  const source = await dataSource();
  const resolved = await resolvePreview(row.link);
  await notion(`/pages/${row.pageId}`, {
    method: "PATCH",
    body: JSON.stringify({ properties: { [source.preview as string]: previewProperty(serializePreview(resolved.preview)) } }),
  });
}
