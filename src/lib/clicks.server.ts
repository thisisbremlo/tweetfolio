/**
 * Counts one post's opens per day and names the day's most opened few.
 *
 * The count lives in this instance's memory and nowhere else. The archive is public and cheap to
 * re-read, and a counter that wants a database, a namespace and their quotas is more moving parts
 * than a mark on three cards is worth. The cost is stated rather than hidden: the marks restart
 * with the instance, so they are a hint at what people open, not a leaderboard.
 *
 * An open only counts when it comes from a client that has not spent its daily allowance yet,
 * so one script cannot carry a post onto the mark on its own.
 */
import { topTrending } from "./trending";

/**
 * Opens per client and day that are counted. Deliberately below the floor: a single client can
 * never get a post there by itself, while a reader working through the archive still counts.
 */
export const CLICKS_PER_CLIENT_PER_DAY = 4;

const ID_RE = /^\d{1,25}$/;

const dayKey = (now: Date) => now.toISOString().slice(0, 10);

/** What became of one open: counted, a made-up id, or over the client's daily allowance. */
export type ClickResult = "counted" | "ignored" | "capped";

let memoryDay = "";
let memoryCounts = new Map<string, number>();
let memoryGuards = new Map<string, number>();

/** A new UTC day is a new map: nothing from yesterday can reach the mark today. */
function rollMemory(now: Date): void {
  const today = dayKey(now);
  if (today !== memoryDay) {
    memoryDay = today;
    memoryCounts = new Map();
    memoryGuards = new Map();
  }
}

function remember(id: string, now: Date): void {
  rollMemory(now);
  memoryCounts.set(id, (memoryCounts.get(id) ?? 0) + 1);
}

function chargeMemory(day: string, client: string): boolean {
  const key = `${day}|${client}`;
  const next = (memoryGuards.get(key) ?? 0) + 1;
  memoryGuards.set(key, next);
  return next <= CLICKS_PER_CLIENT_PER_DAY;
}

function memoryTrending(now: Date): string[] {
  if (dayKey(now) !== memoryDay) return [];
  return topTrending(memoryCounts);
}

/**
 * Counts one open of a post. Anything that is not a post id is ignored, and `client` (an opaque
 * per-day handle, null when the request carries no address) enforces the daily cap.
 */
export async function recordClick(
  id: string,
  now: Date = new Date(),
  client: string | null = null,
): Promise<ClickResult> {
  if (!ID_RE.test(id)) return "ignored";
  const day = dayKey(now);
  // The day has to roll before the allowance is charged, or the reset would wipe the first
  // click's charge and hand the client one extra open.
  rollMemory(now);
  if (client && !chargeMemory(day, client)) return "capped";
  remember(id, now);
  return "counted";
}

/** The posts that earned the mark today, most opened first. */
export async function trendingToday(now: Date = new Date()): Promise<string[]> {
  return memoryTrending(now);
}
