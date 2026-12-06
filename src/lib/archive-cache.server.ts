/**
 * The resolved archive, kept in KV so a fresh instance does not start from nothing.
 *
 * Building the archive costs a walk through every Notion page plus one fxtwitter request per
 * post, and the host spins up a new isolate whenever it feels like it. One JSON value holds
 * the last good archive, so a cold instance can answer from it: copies younger than the
 * freshness window are served as they are, older ones are served while a refresh replaces
 * them (stale-while-revalidate). The same copy is the fallback when Notion stops answering.
 */
import { kvBinding, waitUntil } from "./bindings.server";
import type { TweetsResult } from "./tweets.server";

/** One key per deployment: the archive is a single value, not a collection. */
export const ARCHIVE_KEY = "archive:v1";
/**
 * The generation the stored copy was built under.
 *
 * Publishing or deleting starts a new one. This is what makes invalidation safe against the two
 * holes a plain delete leaves: a refresh that was already running finishes and writes its copy
 * back, and another instance keeps serving the copy in its own memory. A copy names the generation
 * it was built under, so both are recognisable as old instead of looking like the archive.
 */
export const ARCHIVE_EPOCH_KEY = "archive:epoch";
/** A stored copy this young is served as it is, without asking Notion anything. */
export const ARCHIVE_TTL_MS = 5 * 60_000;
/** A copy older than this is probably not just waiting for a refresh, so it is announced. */
export const ARCHIVE_STALE_MS = 6 * 60 * 60_000;
/** Past this the copy is dropped, so an abandoned deployment stops costing storage. */
const KEEP_SECONDS = 14 * 24 * 60 * 60;

export type StoredArchive = { at: number; epoch: string; result: TweetsResult };

/** The same namespace the click counter uses, so one binding can do both jobs. */
const KV_NAMES = ["ARCHIVE_KV", "CACHE_KV", "TRENDING_KV", "KV"] as const;

export function archiveStore() {
  return kvBinding(KV_NAMES);
}

function isStored(value: unknown): value is StoredArchive {
  const entry = value as Partial<StoredArchive> | null | undefined;
  return (
    !!entry &&
    typeof entry.at === "number" &&
    Number.isFinite(entry.at) &&
    typeof entry.epoch === "string" &&
    Array.isArray(entry.result?.tweets)
  );
}

/**
 * The generation every reader compares against.
 *
 * `null` means the host has no store, so this instance's memory is the only copy there is. An
 * empty string is a store that was never invalidated: copies written under it are still current.
 */
export async function archiveEpoch(): Promise<string | null> {
  const store = archiveStore();
  if (!store) return null;
  try {
    return (await store.get(ARCHIVE_EPOCH_KEY)) ?? "";
  } catch (error) {
    console.error("archive cache: could not read the generation", error);
    // An unreadable generation must not grant a warm copy eternal trust; the empty one only
    // matches copies written before any invalidation, which is the honest answer here.
    return "";
  }
}

/**
 * The stored archive, or null when the host has no store, the key is empty, it is junk, or it was
 * built under another generation. Passing the current generation is what keeps a copy that a late
 * refresh wrote back after an invalidation from being served.
 */
export async function readStoredArchive(epoch?: string | null): Promise<StoredArchive | null> {
  const store = archiveStore();
  if (!store) return null;
  try {
    const raw = await store.get(ARCHIVE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!isStored(parsed)) return null;
    if (typeof epoch === "string" && parsed.epoch !== epoch) return null;
    return parsed;
  } catch (error) {
    console.error("archive cache: could not read the stored copy", error);
    return null;
  }
}

/**
 * Starts a new generation and drops the copy, so the next request rebuilds the wall.
 *
 * The generation is written before the copy is deleted, and in that order for a reason: a refresh
 * that finishes in between stamps what it stores with the generation it started under, which every
 * reader then refuses. Deleting alone would let that late write put the pre-publish archive back and
 * leave the wall stale for the whole freshness window.
 */
export async function invalidateArchive(): Promise<string | null> {
  const store = archiveStore();
  if (!store) return null;
  try {
    const epoch = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    await store.put(ARCHIVE_EPOCH_KEY, epoch);
    await store.delete?.(ARCHIVE_KEY);
    return epoch;
  } catch (error) {
    console.error("archive cache: could not invalidate the archive", error);
    return null;
  }
}

/** Writes the archive after the response; a failed write only costs the next cold start. */
export function storeArchive(entry: StoredArchive): void {
  const store = archiveStore();
  if (!store) return;
  const write = store
    .put(ARCHIVE_KEY, JSON.stringify(entry), { expirationTtl: KEEP_SECONDS })
    .catch((error: unknown) => {
      console.error("archive cache: could not store the archive", error);
    });
  waitUntil(write);
}
