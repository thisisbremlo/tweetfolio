/**
 * One counter per post, kept for the current day, so a post that a lot of readers open
 * can carry a mark. There is no database behind this site: the counts live in the memory
 * of the server instance that saw the clicks. They survive while that instance does, are
 * not shared with other instances, and start over when it restarts — enough for a mark
 * that is only about today, and no reason to keep a reader's clicks any longer than that.
 */
const MAX_POSTS = 5000;
const ID_RE = /^\d{1,25}$/;

const dayKey = (now: Date) => now.toISOString().slice(0, 10);

let day = "";
let counts = new Map<string, number>();

/** Counts one open of a post. Anything that is not a post id is ignored. */
export function recordClick(id: string, now: Date = new Date()): void {
  const today = dayKey(now);
  if (today !== day) {
    day = today;
    counts = new Map();
  }
  if (!ID_RE.test(id)) return;
  counts.set(id, (counts.get(id) ?? 0) + 1);
  // The cap is memory, not a ranking: the first id in is the first out.
  if (counts.size > MAX_POSTS) {
    const oldest = counts.keys().next();
    if (!oldest.done) counts.delete(oldest.value);
  }
}

/** Today's clicks by post id, empty when the day has just turned over. */
export function todayClicks(now: Date = new Date()): Record<string, number> {
  if (dayKey(now) !== day) return {};
  return Object.fromEntries(counts);
}
