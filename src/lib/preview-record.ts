/**
 * What one post's card is, once something else has resolved and hosted it.
 *
 * A post on X is not always one picture: it can carry up to four, and a clip comes with a
 * poster. All of them belong to the card — the wall shows a carousel — so the record holds a
 * list, in the order the author posted them, and every file in it is ours.
 *
 * The shape lives here because two sides write and read the same JSON: the publish pipeline that
 * stores it and the server that draws from it. Rows written before carousels existed hold a single
 * `media` object; that is still read, as a list of one, so an old row keeps its picture.
 */

export type PreviewMedia = {
  type: "photo" | "video";
  src: string;
  poster: string | null;
  width: number;
  height: number;
};

export type Preview = {
  /** One entry per picture or clip, in the post's own order. Never empty. */
  items: PreviewMedia[];
  authorName: string;
  authorHandle: string;
  avatar: string | null;
  date: string | null;
};

/** X allows four attachments on a post; the endpoint never reports more, but this is the cap. */
export const MAX_ITEMS = 4;

/* The ratio a card falls back to when the source does not say. X is mostly 4:3 photos and 16:9
 * clips, and a card with the wrong ratio still draws; a card with 0 is a hole in the wall. */
const PHOTO_RATIO = { width: 4, height: 3 };
const VIDEO_RATIO = { width: 16, height: 9 };

const text = (value: unknown): string => (typeof value === "string" ? value : "");
const optional = (value: unknown): string | null => (typeof value === "string" && value ? value : null);

function size(value: unknown, fallback: number): number {
  const number = typeof value === "number" ? value : Number(value);
  return Number.isFinite(number) && number > 0 ? number : fallback;
}

function photoItem(photo: Record<string, any>): PreviewMedia {
  return {
    type: "photo",
    src: text(photo["url"]),
    poster: null,
    width: size(photo["width"], PHOTO_RATIO.width),
    height: size(photo["height"], PHOTO_RATIO.height),
  };
}

function videoItem(video: Record<string, any>): PreviewMedia {
  return {
    type: "video",
    src: text(video["url"]),
    poster: optional(video["thumbnail_url"]),
    width: size(video["width"], VIDEO_RATIO.width),
    height: size(video["height"], VIDEO_RATIO.height),
  };
}

/** One fxtwitter payload as the row keeps it, or null when the post carries nothing to show. */
export function previewFromTweet(tweet: Record<string, any>): Preview | null {
  const videos: Record<string, any>[] = tweet["media"]?.videos ?? [];
  const photos: Record<string, any>[] = tweet["media"]?.photos ?? [];

  // A clip and pictures never share a post on X, so the list is one or the other.
  const items = (videos.length ? [videoItem(videos[0] as Record<string, any>)] : photos.slice(0, MAX_ITEMS).map(photoItem)).filter(
    (item) => item.src !== "",
  );
  if (items.length === 0) return null;
  const created = tweet["created_timestamp"];
  return {
    items,
    authorName: text(tweet["author"]?.name),
    authorHandle: text(tweet["author"]?.screen_name),
    avatar: optional(tweet["author"]?.avatar_url),
    date: typeof created === "number" ? new Date(created * 1000).toISOString() : null,
  };
}

function asItem(value: unknown): PreviewMedia | null {
  if (!value || typeof value !== "object") return null;
  const media = value as Record<string, unknown>;
  const type = media["type"];
  if (type !== "photo" && type !== "video") return null;
  const src = text(media["src"]);
  if (!src) return null;
  const ratio = type === "video" ? VIDEO_RATIO : PHOTO_RATIO;
  return {
    type,
    src,
    poster: type === "video" ? optional(media["poster"]) : null,
    width: size(media["width"], ratio.width),
    height: size(media["height"], ratio.height),
  };
}

/** The stored JSON back into a card. Garbage in the column is a row without one, not a crash. */
export function parsePreview(raw: string): Preview | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object") return null;
  const record = parsed as Record<string, unknown>;
  // `items` is the current shape; `media` is a row written before carousels, a list of one.
  const rawItems = Array.isArray(record["items"])
    ? record["items"]
    : record["media"]
      ? [record["media"]]
      : [];
  const items = rawItems.map(asItem).filter((item): item is PreviewMedia => item !== null);
  if (items.length === 0) return null;
  return {
    items,
    authorName: text(record["authorName"]),
    authorHandle: text(record["authorHandle"]),
    avatar: optional(record["avatar"]),
    date: optional(record["date"]),
  };
}

/** The value the row keeps. One JSON string, because six columns would drift apart. */
export function serializePreview(preview: Preview): string {
  return JSON.stringify(preview);
}
