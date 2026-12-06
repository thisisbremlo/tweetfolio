/**
 * What one post's preview is, once something else has resolved and hosted it.
 *
 * The archive draws a card from a Notion row alone, and the part Notion does not know — the
 * picture, its size, the author, the avatar, the date — is resolved once, when the post is added
 * (/admin), and stored in the row. A row that carries it is never asked about again, which is
 * what keeps a refresh at a handful of requests however many posts the archive holds.
 *
 * The shape lives here because two sides write and read the same JSON: the publish pipeline that
 * stores it and the server that draws from it.
 */

export type PreviewMedia = {
  type: "photo" | "video";
  src: string;
  poster: string | null;
  width: number;
  height: number;
};

export type Preview = {
  media: PreviewMedia;
  authorName: string;
  authorHandle: string;
  avatar: string | null;
  date: string | null;
};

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

/** One fxtwitter payload as the row keeps it, or null when the post carries no picture or clip. */
export function previewFromTweet(tweet: Record<string, any>): Preview | null {
  const video = tweet["media"]?.videos?.[0];
  const photo = tweet["media"]?.photos?.[0];
  const ratio = video ? VIDEO_RATIO : PHOTO_RATIO;
  const media: PreviewMedia | null = video
    ? {
        type: "video",
        src: text(video.url),
        poster: optional(video.thumbnail_url),
        width: size(video.width, ratio.width),
        height: size(video.height, ratio.height),
      }
    : photo
      ? {
          type: "photo",
          src: text(photo.url),
          poster: null,
          width: size(photo.width, ratio.width),
          height: size(photo.height, ratio.height),
        }
      : null;
  if (!media || !media.src) return null;
  const created = tweet["created_timestamp"];
  return {
    media,
    authorName: text(tweet["author"]?.name),
    authorHandle: text(tweet["author"]?.screen_name),
    avatar: optional(tweet["author"]?.avatar_url),
    date: typeof created === "number" ? new Date(created * 1000).toISOString() : null,
  };
}

/** The stored JSON back into a preview. Garbage in the column is a row without one, not a crash. */
export function parsePreview(raw: string): Preview | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object") return null;
  const record = parsed as Record<string, unknown>;
  const media = record["media"] as Record<string, unknown> | undefined;
  if (!media) return null;
  const type = media["type"];
  if (type !== "photo" && type !== "video") return null;
  const src = text(media["src"]);
  if (!src) return null;
  const ratio = type === "video" ? VIDEO_RATIO : PHOTO_RATIO;
  return {
    media: {
      type,
      src,
      poster: type === "video" ? optional(media["poster"]) : null,
      width: size(media["width"], ratio.width),
      height: size(media["height"], ratio.height),
    },
    authorName: text(record["authorName"]),
    authorHandle: text(record["authorHandle"]),
    avatar: optional(record["avatar"]),
    date: optional(record["date"]),
  };
}

/** The value the row keeps. One JSON string, because five columns would drift apart. */
export function serializePreview(preview: Preview): string {
  return JSON.stringify(preview);
}
