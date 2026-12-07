/**
 * One clip, one download. The list hover builds a fresh <video> for every row the pointer comes
 * back to, and a fresh element has no buffer: it re-reads the file and starts on the poster
 * instead of the first frame. The bytes are therefore read once and handed out as a blob URL,
 * which every later element can play at once.
 *
 * A blob lives as long as the document, so a reload reads the clip once more; what this removes
 * is the read per hover. A download that fails is not remembered, so the next hover retries.
 */

const clips = new Map<string, string>();
const pending = new Map<string, Promise<string | null>>();

/** The blob already made for this clip, if its download has finished. */
export function cachedClip(src: string): string | null {
  return clips.get(src) ?? null;
}

/** Reads the clip once and resolves to its blob URL, or null when the file cannot be read. */
export function cacheClip(src: string): Promise<string | null> {
  const done = clips.get(src);
  if (done) return Promise.resolve(done);
  const running = pending.get(src);
  if (running) return running;

  /* Low priority: the element that is starting right now streams the same clip, and the copy for
   * the next hover must not take the bandwidth it needs. */
  const task = fetch(src, { cache: "force-cache", priority: "low" })
    .then((response) => {
      if (!response.ok) throw new Error(`clip ${response.status}`);
      return response.blob();
    })
    .then((blob) => {
      const url = URL.createObjectURL(blob);
      clips.set(src, url);
      return url;
    })
    .catch(() => null)
    .finally(() => {
      pending.delete(src);
    });

  pending.set(src, task);
  return task;
}
