/**
 * Where a post's media lives in the repository.
 *
 * One folder per author, one per post inside it:
 *
 *     media/studio/1893456789012345678/video-9f2c1a4b.mp4
 *     media/studio/1893456789012345678/poster-77de01c3.jpg
 *     media/another_handle/1893999999999999999/photo-0ab12c3d.jpg
 *
 * The archive is curated by person as much as by post — the same designer turns up again and
 * again — so the author is the first axis, not an afterthought in a filename. Everything below it
 * is per post and per file role, which means an author can have any number of posts, a post can
 * have a clip and its poster, and no two posts can ever overwrite each other.
 *
 * The fingerprint is a hash of the file's first bytes: re-publishing a post whose media changed
 * writes a new name instead of silently replacing a picture another row may still point at, and a
 * name that never existed cannot be stale in jsDelivr's cache.
 */

export const MEDIA_ROOT = "media";

export type MediaRole = "photo" | "video" | "poster";

/** A handle as a directory name: lower case, nothing a filesystem or a URL would argue with. */
export function authorSlug(handle: string): string {
  const slug = handle
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, "");
  return slug || "unknown";
}

/** The folder one post's files belong in. */
export function mediaFolder(handle: string, id: string): string {
  return `${MEDIA_ROOT}/${authorSlug(handle)}/${id}`;
}

/** The file inside that folder. */
export function mediaFile(folder: string, role: MediaRole, fingerprint: string, extension: string): string {
  return `${folder}/${role}-${fingerprint}.${extension}`;
}
