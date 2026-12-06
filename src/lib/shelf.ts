/**
 * The reader's own shelf: post ids kept in localStorage, no account, no server. The same
 * id list also travels in `?shelf=` so a shelf can be handed to someone else as a link.
 */
const KEY = "tweetfolio.shelf";
const MAX_IDS = 200;
// "id-" is not decoration: a bare id in the query string is a number to the router's JSON
// search parser, so a one-post shelf would come out as ?shelf=%222%22. The prefix keeps the
// value a string as written, and older links without it still read.
const ID_RE = /^(?:id-)?(\d{1,25})$/;

/** Ids from a `?shelf=` value or a stored list: unique, in the order given. */
export function parseShelf(raw: string | null | undefined): string[] {
  if (!raw) return [];
  const ids: string[] = [];
  for (const part of raw.split(",")) {
    const id = part.trim().match(ID_RE)?.[1];
    if (!id || ids.includes(id)) continue;
    ids.push(id);
    if (ids.length === MAX_IDS) break;
  }
  return ids;
}

/** The value for `?shelf=`, so a shelf can be pasted into a message. */
export function shelfParam(ids: string[]): string {
  return ids.map((id) => `id-${id}`).join(",");
}

/** Adds an id, or takes it off; the newest save is kept when the shelf is full. */
export function toggleShelfId(ids: string[], id: string): string[] {
  if (ids.includes(id)) return ids.filter((each) => each !== id);
  return [...ids, id].slice(-MAX_IDS);
}

type Store = Pick<Storage, "getItem" | "setItem">;

function browserStore(): Store | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    // Blocked storage throws on access, not just on write.
    return null;
  }
}

export function readShelf(storage: Store | null = browserStore()): string[] {
  try {
    return parseShelf(storage?.getItem(KEY));
  } catch {
    return [];
  }
}

/** Best effort: a browser in private mode refuses to write, and the shelf is a nicety. */
export function writeShelf(ids: string[], storage: Store | null = browserStore()): void {
  try {
    storage?.setItem(KEY, ids.join(","));
  } catch {
    /* the shelf just does not survive the next reload */
  }
}
