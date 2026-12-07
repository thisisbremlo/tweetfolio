/**
 * One Twitter link in, one published card out — every picture or clip the post carries.
 *
 * What happens when the owner pastes a link on /admin:
 *
 *   1. the public preview endpoint says what the post holds (one request);
 *   2. each picture or clip is downloaded once, so the reader never asks X's CDN for it;
 *   3. the files are committed under `media/<author>/<post>/` (src/lib/media-path.ts) and served
 *      from jsDelivr — a URL that is ours, that survives the post being deleted on X, and that no
 *      third party can rate-limit. A carousel's files land in one commit, or in as many packages as
 *      the size budget needs (src/lib/github-commit.server.ts);
 *   4. the row is created in Notion with those URLs inside its `Preview` column.
 *
 * From then on the site draws the card from the row and makes no request to anyone. That is what
 * lets the archive hold hundreds of posts on a free plan.
 *
 * Size: a picture is re-encoded on the way in (src/lib/compress.server.ts: width capped at 1600,
 * WebP at quality 82) through Cloudflare Images — the binding where a Worker has one, the image
 * service on the outbound fetch where Pages is the host — and only falls back to X's `large` variant
 * when neither answered. Either way the bytes are transformed once, here, and the site serves a
 * plain file afterwards. A clip cannot be re-encoded at all — a Worker has no video encoder — so the
 * format that arrives is the format that ships, and one above jsDelivr's 20 MB ceiling is reported
 * back with its size instead of being half-published.
 */
import { encodeImage, fetchEncodedImage, imagesBinding } from "./compress.server";
import { commitMedia, type MediaBlob } from "./github-commit.server";
import { mediaFile, mediaFolder } from "./media-path";
// The wall is a cached copy of Notion; publishing has to invalidate it or the new card waits.
import { forgetArchive } from "./tweets.server";
import { CONTENT_PROP_RE, PREVIEW_PROP_RE } from "./notion-props";
import { dataSourceId, NOTION, NOTION_VERSION } from "./notion-source.server";
import { previewFromTweet, serializePreview, type Preview } from "./preview-record";
import { statusId } from "./tweet-link";

const FX = "https://api.fxtwitter.com/status/";
/** What the preview endpoint sees as the caller. It answers 401 to a request without a name. */
const USER_AGENT = "tweetfolio/1.0 (+https://tweetfolio.fyi)";
const REPO = "thisisbremlo/tweetfolio";
const BRANCH = "main";
const CDN = "https://cdn.jsdelivr.net/gh";
const MAX_BYTES = 20 * 1024 * 1024;
const TIMEOUT_MS = 60_000;

export type Published = {
  id: string;
  link: string;
  /** How many pictures or clips the card holds; more than one is a carousel. */
  items: number;
  files: string[];
  /** How many commits the files took: more than one when the post had to be split into packages. */
  commits: number;
  pageId: string;
};

function env(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

const EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "video/mp4": "mp4",
  "video/quicktime": "mov",
};

/**
 * Which of X's own variants of the same upload to download.
 *
 * With an Images binding the bytes are re-encoded anyway, so the original is the better input: it is
 * the one worth downscaling from. Without one, the `large` variant is the only thing that saves
 * size, because nothing afterwards will.
 */
export function sourceVariant(url: string, reencode: boolean): string {
  if (!url.includes("pbs.twimg.com")) return url;
  const name = reencode ? "orig" : "large";
  return /([?&])name=[^&]+/.test(url) ? url.replace(/([?&])name=[^&]+/, `$1name=${name}`) : url;
}

/**
 * The post as the preview endpoint reports it.
 *
 * The endpoint answers `401` to a request that arrives without a `User-Agent`, which is exactly what
 * a Worker's `fetch` sends unless told otherwise — the header is how the API tells an app from a
 * scraper. It is set here rather than relied on, and the failure names the body so the next refusal
 * is readable instead of just "401".
 */
export async function fetchPost(id: string): Promise<Record<string, unknown>> {
  const response = await fetch(`${FX}${id}`, {
    headers: { "user-agent": USER_AGENT, accept: "application/json" },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(
      `the preview endpoint answered ${response.status}: ${(await response.text()).slice(0, 200)}`,
    );
  }
  const payload = (await response.json()) as { tweet?: Record<string, unknown> };
  if (!payload.tweet) throw new Error("the post could not be read");
  return payload.tweet;
}

/** The file and its type, after the size ceilings have had their say. */
async function download(
  url: string,
): Promise<{ bytes: Uint8Array; extension: string; type: string }> {
  const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!response.ok) throw new Error(`the media answered ${response.status}`);
  const declared = Number(response.headers.get("content-length") ?? 0);
  if (declared > MAX_BYTES) {
    throw new Error(
      `a file is ${(declared / 1048576).toFixed(1)} MB; jsDelivr takes at most 20 MB`,
    );
  }
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.length > MAX_BYTES) {
    throw new Error(
      `a file is ${(bytes.length / 1048576).toFixed(1)} MB; jsDelivr takes at most 20 MB`,
    );
  }
  const type =
    (response.headers.get("content-type") ?? "").split(";")[0]?.trim().toLowerCase() ?? "";
  const extension = EXTENSIONS[type];
  if (!extension) throw new Error(`a file is ${type || "of no known type"}, which is not hostable`);
  return { bytes, extension, type };
}

/** A property as the data source schema describes it: its type, and the options a select holds. */
type SchemaProperty = {
  type?: string;
  select?: { options?: { name?: string }[] };
  multi_select?: { options?: { name?: string }[] };
};

/** The few fields of a Notion answer this module reads; the API sends far more. */
type NotionAnswer = {
  id?: string;
  results?: {
    id?: string;
    properties?: Record<string, { type?: unknown; url?: unknown; rich_text?: unknown[] }>;
  }[];
  has_more?: boolean;
  next_cursor?: string | null;
  properties?: Record<string, SchemaProperty>;
};

async function notion(path: string, init: RequestInit = {}): Promise<NotionAnswer> {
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
  title?: string | undefined;
  link?: string | undefined;
  preview?: string | undefined;
  /** A content/text/post column, when the database has one: where the post's words are kept. */
  content?: string | undefined;
  category?: string | undefined;
  tags?: string | undefined;
  /** The "Added date" column, preferred by name; any date column otherwise. */
  date?: string | undefined;
  /** What the curator may choose in /admin — the options the schema actually offers. */
  options: { categories: string[]; tags: string[] };
};

/** The data source plus the three columns the pipeline writes into, found by type. */
export async function dataSource(): Promise<DataSource> {
  // The configured id may be the database a Notion URL carries; only its data source can be read.
  const id = await dataSourceId();
  const schema = await notion(`/data_sources/${id}`);
  const properties = (schema.properties ?? {}) as Record<string, SchemaProperty>;
  const ofType = (type: string) =>
    Object.entries(properties).find(([, value]) => value.type === type)?.[0];
  const named = Object.entries(properties).find(
    ([key, value]) => PREVIEW_PROP_RE.test(key.trim()) && value.type === "rich_text",
  )?.[0];
  const category = ofType("select");
  const tags = ofType("multi_select");
  const optionsOf = (name: string | undefined, kind: "select" | "multi_select"): string[] => {
    if (!name) return [];
    const options = (properties[name]?.[kind]?.options ?? []).map((option) => option.name);
    return options.filter((option): option is string => Boolean(option));
  };
  /* The archive keeps the post's words where a content column exists; the pipeline writes the
   * same column, so a row published today is searchable like the ones before it. */
  const content = Object.entries(properties).find(
    ([key, value]) =>
      value.type === "rich_text" &&
      CONTENT_PROP_RE.test(key.trim()) &&
      !PREVIEW_PROP_RE.test(key.trim()),
  )?.[0];
  const source: DataSource = {
    id,
    title: ofType("title"),
    link: ofType("url"),
    preview: named,
    content,
    category,
    tags,
    // "Added date" when the database names it that; the first date column otherwise.
    date:
      Object.keys(properties).find(
        (name) => properties[name]?.type === "date" && /added/i.test(name),
      ) ?? ofType("date"),
    options: { categories: optionsOf(category, "select"), tags: optionsOf(tags, "multi_select") },
  };
  if (!source.title)
    throw new Error("The data source has no title property, so a row cannot be named.");
  if (!source.link)
    throw new Error("The data source has no URL property to keep the post link in.");
  if (!source.preview) {
    throw new Error(
      `Add a text property named "Preview" to the data source; that is where the card is kept.`,
    );
  }
  return source;
}

export type OptionKind = "category" | "tag";

/**
 * The option as it will be stored: trimmed, inner runs of spaces collapsed, matched against the
 * schema without regard to case. Notion matches option names the same way, so adding a duplicate
 * would silently reuse the old one; `created` says which happened, so the page can stay honest.
 */
export function planOption(existing: string[], raw: string): { name: string; created: boolean } {
  const name = raw.trim().replace(/\s+/g, " ");
  if (!name) throw new Error("Give the new option a name.");
  if (name.length > 100) throw new Error("Notion keeps an option name to 100 characters.");
  const match = existing.find((option) => option.toLowerCase() === name.toLowerCase());
  return { name: match ?? name, created: !match };
}

/**
 * Adds a category or tag to the data source itself, so the next publish can write it.
 *
 * Notion wants the complete option list on a schema update — an option left out is removed — so
 * every existing name goes back with the new one appended. Names alone are enough: Notion matches
 * them case-insensitively and keeps the option's id and colour.
 */
export async function addOption(
  kind: OptionKind,
  raw: string,
): Promise<{ options: string[]; option: string; created: boolean }> {
  const source = await dataSource();
  const property = kind === "category" ? source.category : source.tags;
  if (!property) {
    throw new Error(
      kind === "category"
        ? "The data source has no select property for categories."
        : "The data source has no multi-select property for tags.",
    );
  }
  const schema = await notion(`/data_sources/${source.id}`);
  const key = kind === "category" ? "select" : "multi_select";
  const options = (schema.properties?.[property]?.[key]?.options ?? [])
    .map((option) => option.name)
    .filter((name): name is string => Boolean(name));
  const plan = planOption(options, raw);
  if (!plan.created) return { options, option: plan.name, created: false };
  await notion(`/data_sources/${source.id}`, {
    method: "PATCH",
    body: JSON.stringify({
      properties: {
        [property]: {
          [key]: { options: [...options, plan.name].map((name) => ({ name })) },
        },
      },
    }),
  });
  return { options: [...options, plan.name], option: plan.name, created: true };
}

const cdnUrl = (path: string) => `${CDN}/${REPO}@${BRANCH}/${path}`;

/**
 * The parent a new row is created under.
 *
 * Since API version 2025-09-03 a database is only the container: rows belong to a data source, so
 * the parent names the source and nothing else. Sending `database_id` beside `data_source_id` —
 * which this module used to do — makes Notion validate the database branch and refuse the request
 * outright: `validation_error: body.parent.type should be "database_id" or undefined, instead was
 * "data_source_id"`. The database is still where the data source lives; the row does not name it.
 */
export function pageParent(dataSourceId: string) {
  return { type: "data_source_id" as const, data_source_id: dataSourceId };
}

/**
 * A picture, re-encoded if anything here can do that, and otherwise exactly what X serves.
 *
 * Three routes, in order of how much they save: the Images binding (Workers), the image service on
 * the outbound fetch (Pages, where the binding is not available), and X's own `large` variant when
 * neither answered. A post must publish either way, so every step falls through instead of failing.
 */
async function picture(
  source: string,
  reencode: boolean,
): Promise<{ bytes: Uint8Array; extension: string }> {
  if (reencode) {
    const raw = await download(sourceVariant(source, true));
    const encoded = await encodeImage({ bytes: raw.bytes, type: raw.type });
    return encoded ?? { bytes: raw.bytes, extension: raw.extension };
  }
  const transformed = await fetchEncodedImage(sourceVariant(source, true));
  if (transformed) return transformed;
  const raw = await download(sourceVariant(source, false));
  return { bytes: raw.bytes, extension: raw.extension };
}

/**
 * Resolves a link into a card whose files are hosted, without writing to Notion yet. The files come
 * back so the caller can land them in one commit, or a few; the preview's sources are already the CDN's.
 */
export async function resolvePreview(
  link: string,
): Promise<{ id: string; link: string; preview: Preview; text: string; files: MediaBlob[] }> {
  const id = statusId(link);
  if (!id) throw new Error("That is not a link to a post on X.");
  const payload = await fetchPost(id);
  const preview = previewFromTweet(payload);
  if (!preview) throw new Error("That post has no picture or clip, so there is no card to draw.");

  // One folder per author, one per post inside it: a designer with forty posts keeps forty
  // folders instead of forty files in one directory, and nothing can land on someone else's.
  const folder = mediaFolder(preview.authorHandle, id);
  const carousel = preview.items.length > 1;
  const files: MediaBlob[] = [];
  // Asked once: with an Images binding the picture is re-encoded on the way in, so the original is
  // the better download; without one, X's smaller variant is the only saving there is.
  const reencode = imagesBinding() !== null;

  const take = async (source: string, role: "photo" | "video" | "poster", position?: number) => {
    const { bytes, extension } =
      role === "photo" ? await picture(source, reencode) : await download(source);
    const fingerprint = [
      ...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes.slice(0, 65536))),
    ]
      .slice(0, 4)
      .map((byte) => byte.toString(16).padStart(2, "0"))
      .join("");
    const path = mediaFile(folder, role, fingerprint, extension, position);
    files.push({ path, bytes });
    return cdnUrl(path);
  };

  for (const [index, item] of preview.items.entries()) {
    if (item.type === "photo") {
      item.src = await take(item.src, "photo", carousel ? index + 1 : undefined);
      continue;
    }
    item.src = await take(item.src, "video");
    if (item.poster) item.poster = await take(item.poster, "poster");
  }

  const handle = preview.authorHandle;
  return {
    id,
    link: handle ? `https://x.com/${handle}/status/${id}` : link,
    preview,
    text: String(payload["text"] ?? ""),
    files,
  };
}

/**
 * How many characters of the card's record the `Preview` property may hold. Notion's own ceiling is
 * 2000 per rich-text value; staying below it leaves room for the value Notion wraps around it.
 */
export const PREVIEW_CHAR_LIMIT = 1900;

/**
 * The record as it goes into the row: whole, or not at all.
 *
 * The value is one JSON string, so a cut is not a smaller card — it parses as nothing, and the row
 * reads as degraded from then on with nothing saying why. It is therefore never truncated.
 *
 * A full carousel is what gets near the ceiling, and its length is mostly `src` URLs. The avatar is
 * the one field a card can live without, so it is dropped before a post that would otherwise fit is
 * refused — losing the face on the card is smaller than losing the post.
 */
export function previewContent(preview: Preview): string {
  const full = serializePreview(preview);
  if (full.length <= PREVIEW_CHAR_LIMIT) return full;

  const withoutAvatar = serializePreview({ ...preview, avatar: null });
  if (withoutAvatar.length <= PREVIEW_CHAR_LIMIT) return withoutAvatar;

  throw new Error(
    `The card's record is ${full.length} characters (${withoutAvatar.length} without the avatar); Notion keeps ${PREVIEW_CHAR_LIMIT} in the Preview property. Nothing was committed or written.`,
  );
}

function richTextProperty(content: string): Record<string, unknown> {
  return { rich_text: [{ type: "text", text: { content } }] };
}

/** What the curator picked in /admin; nothing means the row says nothing about it. */
export type PublishChoices = { category?: string | undefined; tags?: string[] | undefined };

/** The row's name: the X handle, which is what a curator scans for. A post whose author could not
 *  be read falls back to its words rather than to an empty title. */
export function titleFor(handle: string, text: string): string {
  const clean = handle.trim().replace(/^@/, "");
  return clean ? `@${clean}` : text.trim().slice(0, 1900);
}

/**
 * The properties a new row is written with.
 *
 * The title holds the author's handle, not the post's text: rows are scanned by who made the post,
 * and a full post turns every title into a paragraph. The words are not dropped — where the data
 * source has a content/text/post column (the one the archive already prefers), they go there, so
 * the card teaser and the search keep working.
 *
 * Category and tags are the curator's pick in /admin, checked against the schema's own options so
 * a stale page cannot write a value the column no longer offers. The date is the day the row was
 * written, in UTC, because the archive's days are UTC days.
 */
export function rowProperties(input: {
  source: DataSource;
  handle: string;
  link: string;
  preview: string;
  text: string;
  choices?: PublishChoices;
  now?: Date;
}): Record<string, unknown> {
  const { source, handle, link, preview, text, choices = {}, now = new Date() } = input;
  const properties: Record<string, unknown> = {
    [source.title as string]: {
      title: [{ type: "text", text: { content: titleFor(handle, text) } }],
    },
    [source.link as string]: { url: link },
    [source.preview as string]: richTextProperty(preview),
  };

  if (source.content) properties[source.content] = richTextProperty(text.trim().slice(0, 1900));

  if (choices.category && source.category) {
    if (!source.options.categories.includes(choices.category)) {
      throw new Error(
        `"${choices.category}" is not a category of this data source; it offers ${
          source.options.categories.join(", ") || "none"
        }.`,
      );
    }
    properties[source.category] = { select: { name: choices.category } };
  }

  const tags = (choices.tags ?? []).filter((tag) => source.options.tags.includes(tag));
  if (source.tags && tags.length > 0) {
    properties[source.tags] = { multi_select: tags.map((name) => ({ name })) };
  }

  if (source.date) properties[source.date] = { date: { start: now.toISOString().slice(0, 10) } };

  return properties;
}

/** Creates the row the archive will read. The files are committed before it, never after. */
export async function publish(link: string, choices: PublishChoices = {}): Promise<Published> {
  const source = await dataSource();
  const resolved = await resolvePreview(link);
  // Before the files go up: a record that cannot be stored must not leave media behind.
  const record = previewContent(resolved.preview);
  const commits = await commitMedia(resolved.files, `Add media for ${resolved.link}`);
  const page = await notion("/pages", {
    method: "POST",
    body: JSON.stringify({
      parent: pageParent(source.id),
      properties: rowProperties({
        source,
        handle: resolved.preview.authorHandle,
        link: resolved.link,
        preview: record,
        text: resolved.text,
        choices,
      }),
    }),
  });
  // The row exists now; an answer without its id could not be filled or linked to later.
  if (!page.id) throw new Error("Notion created the row without an id.");
  await forgetArchive();
  return {
    id: resolved.id,
    link: resolved.link,
    items: resolved.preview.items.length,
    files: resolved.files.map((file) => file.path),
    commits,
    pageId: page.id,
  };
}
