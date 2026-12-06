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
/** A stored copy this young is served as it is, without asking Notion anything. */
export const ARCHIVE_TTL_MS = 5 * 60_000;
/** A copy older than this is probably not just waiting for a refresh, so it is announced. */
export const ARCHIVE_STALE_MS = 6 * 60 * 60_000;
/** Past this the copy is dropped, so an abandoned deployment stops costing storage. */
const KEEP_SECONDS = 14 * 24 * 60 * 60;

export type StoredArchive = { at: number; result: TweetsResult };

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
    Array.isArray(entry.result?.tweets)
  );
}

/** The stored archive, or null when the host has no store, the key is empty or it is junk. */
export async function readStoredArchive(): Promise<StoredArchive | null> {
  const store = archiveStore();
  if (!store) return null;
  try {
    const raw = await store.get(ARCHIVE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return isStored(parsed) ? parsed : null;
  } catch (error) {
    console.error("archive cache: could not read the stored copy", error);
    return null;
  }
}

/**
 * Drops the stored archive so the next request rebuilds it.
 *
 * Used after an entry is deleted: the copy is served for up to the freshness window, and a card
 * that was just deleted coming back for five minutes is worse than one slow rebuild. A store that
 * cannot delete has nothing to clear, and a failed clear only costs the old copy's TTL.
 */
export async function clearArchive(): Promise<boolean> {
  const store = archiveStore();
  if (!store?.delete) return false;
  try {
    await store.delete(ARCHIVE_KEY);
    return true;
  } catch (error) {
    console.error("archive cache: could not clear the archive", error);
    return false;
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
