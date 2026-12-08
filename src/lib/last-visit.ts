/**
 * What the reader saw last time, so the wall can name what is new since then.
 *
 * The archive carries the date of a post, not the date it was added, so "new" cannot come
 * from the posts themselves. It comes from the reader: the ids that were on the wall at the
 * last visit are kept here, and a card whose id is not among them arrived in between. No
 * account and no cookie — the same localStorage the shelf uses.
 */
const KEY = "tweetfolio.last-visit";

/** Enough for a long archive, small enough that the stored value stays a short string. */
const MAX_SEEN = 2000;

export type Visit = { at: string; ids: string[] };

type Store = Pick<Storage, "getItem" | "setItem">;

function browserStore(): Store | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    // Blocked storage throws on access, not just on write.
    return null;
  }
}

/** The last visit, or null on a first visit, an unreadable value or blocked storage. */
export function readVisit(storage: Store | null = browserStore()): Visit | null {
  try {
    const raw = storage?.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { at?: unknown; ids?: unknown };
    const at = typeof parsed.at === "string" ? parsed.at : "";
    const ids = Array.isArray(parsed.ids)
      ? parsed.ids.filter((id): id is string => typeof id === "string")
      : [];
    if (!at || ids.length === 0) return null;
    return { at, ids: ids.slice(-MAX_SEEN) };
  } catch {
    return null;
  }
}

/** Best effort: a browser in private mode refuses to write, and the strip is a nicety. */
export function writeVisit(
  ids: readonly string[],
  at: Date = new Date(),
  storage: Store | null = browserStore(),
): void {
  try {
    storage?.setItem(KEY, JSON.stringify({ at: at.toISOString(), ids: ids.slice(-MAX_SEEN) }));
  } catch {
    /* the next visit just reads as a first one */
  }
}

/**
 * The posts that were not on the wall at the last visit, in the order given. A first visit
 * yields nothing: every post would count as new, which says nothing to a new reader.
 */
export function unseen<T extends { id: string }>(
  seen: readonly string[],
  posts: readonly T[],
): T[] {
  if (seen.length === 0) return [];
  const before = new Set(seen);
  return posts.filter((post) => !before.has(post.id));
}

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const sameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() &&
  a.getMonth() === b.getMonth() &&
  a.getDate() === b.getDate();

/**
 * How the strip names the last visit: "today" and "yesterday" when they are that close —
 * a date would read as longer ago than a visit yesterday — and the day and month otherwise,
 * with the year only when it is not the current one.
 */
export function sinceLabel(iso: string, now: Date = new Date()): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  if (sameDay(date, now)) return "today";
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (sameDay(date, yesterday)) return "yesterday";
  const label = `${date.getDate()} ${MONTHS[date.getMonth()]}`;
  return date.getFullYear() === now.getFullYear() ? label : `${label} ${date.getFullYear()}`;
}
