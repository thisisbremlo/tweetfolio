/**
 * Counts one post's opens per day and names the day's most opened few.
 *
 * The count has to outlive a single server instance, so it goes to whichever store the host
 * offers — a D1 database or a KV namespace — and only falls back to this instance's memory
 * when neither binding is there (local dev, a host without storage). D1 is preferred: the
 * increment is one atomic upsert, where KV has to read, add and write back. Nothing is kept
 * past the day the count belongs to.
 *
 * An open only counts when it comes from a client that has not spent its daily allowance yet,
 * so one script cannot carry a post onto the mark on its own.
 */
import { bindingsEnv, isD1, isKV, type D1Like, type KVLike } from "./bindings.server";
import { topTrending, TRENDING_MIN_CLICKS, TRENDING_TOP } from "./trending";

const TABLE = "trending_clicks";
const GUARDS = "click_guards";

/**
 * Opens per client and day that are counted. Deliberately below the floor: a single client can
 * never get a post there by itself, while a reader working through the archive still counts.
 */
export const CLICKS_PER_CLIENT_PER_DAY = 4;

const ID_RE = /^\d{1,25}$/;
const TTL_SECONDS = 2 * 24 * 60 * 60;

const dayKey = (now: Date) => now.toISOString().slice(0, 10);

/** What became of one open: counted, a made-up id, or over the client's daily allowance. */
export type ClickResult = "counted" | "ignored" | "capped";

/* ------------------------------------------------------------------ memory fallback */

let memoryDay = "";
let memoryCounts = new Map<string, number>();
let memoryGuards = new Map<string, number>();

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

/* ------------------------------------------------------------------ bindings */

export { attachBindings } from "./bindings.server";

let kv: KVLike | null = null;
let db: D1Like | null = null;
let schema: Promise<void> | null = null;
const UNBOUND = Symbol("unbound");
let boundEnv: unknown = UNBOUND;

/**
 * D1 or KV, resolved once per env. Names: DB or TRENDING_DB for D1, TRENDING_KV or KV for
 * KV — the same namespace the archive cache reads.
 */
function stores(): { db: D1Like | null; kv: KVLike | null } {
  const env = bindingsEnv();
  if (env !== boundEnv) {
    const bindings = (env ?? {}) as Record<string, unknown>;
    db = isD1(bindings["DB"]) ? bindings["DB"] : isD1(bindings["TRENDING_DB"]) ? bindings["TRENDING_DB"] : null;
    kv = isKV(bindings["TRENDING_KV"])
      ? bindings["TRENDING_KV"]
      : isKV(bindings["KV"])
        ? bindings["KV"]
        : null;
    boundEnv = env;
  }
  return { db, kv };
}

/** The tables are created on first use: the site has no migration step to hang them on. */
function readyD1(store: D1Like): Promise<void> {
  schema ??= (async () => {
    await store
      .prepare(
        `CREATE TABLE IF NOT EXISTS ${TABLE} (day TEXT NOT NULL, post_id TEXT NOT NULL, count INTEGER NOT NULL, PRIMARY KEY (day, post_id))`,
      )
      .run();
    await store
      .prepare(
        `CREATE TABLE IF NOT EXISTS ${GUARDS} (day TEXT NOT NULL, client TEXT NOT NULL, count INTEGER NOT NULL, PRIMARY KEY (day, client))`,
      )
      .run();
  })().catch((error: unknown) => {
    schema = null;
    throw error;
  });
  return schema;
}

/** Counts this open against the client's day and says whether it may still be counted. */
async function chargeD1(store: D1Like, day: string, client: string): Promise<boolean> {
  const { results } = await store
    .prepare(
      `INSERT INTO ${GUARDS} (day, client, count) VALUES (?, ?, 1) ON CONFLICT(day, client) DO UPDATE SET count = count + 1 RETURNING count`,
    )
    .bind(day, client)
    .all<{ count: number }>();
  const count = results?.[0]?.count;
  return typeof count !== "number" || count <= CLICKS_PER_CLIENT_PER_DAY;
}

async function chargeKv(store: KVLike, day: string, client: string): Promise<boolean> {
  const key = `opens:${day}:${client}`;
  const next = Number((await store.get(key)) ?? 0) + 1;
  await store.put(key, String(next), { expirationTtl: TTL_SECONDS });
  return next <= CLICKS_PER_CLIENT_PER_DAY;
}

/* ------------------------------------------------------------------ store */

/**
 * Counts one open of a post. Anything that is not a post id is ignored, and `client` (an
 * opaque per-day handle, null when the request carries no address) enforces the daily cap.
 */
export async function recordClick(
  id: string,
  now: Date = new Date(),
  client: string | null = null,
): Promise<ClickResult> {
  if (!ID_RE.test(id)) return "ignored";
  const day = dayKey(now);
  const { db, kv } = stores();

  if (db) {
    try {
      await readyD1(db);
      if (client && !(await chargeD1(db, day, client))) return "capped";
      await db
        .prepare(
          `INSERT INTO ${TABLE} (day, post_id, count) VALUES (?, ?, 1) ON CONFLICT(day, post_id) DO UPDATE SET count = count + 1`,
        )
        .bind(day, id)
        .run();
      return "counted";
    } catch (error) {
      console.error("click counter: D1 write failed, counting in memory instead", error);
    }
  }

  if (kv) {
    try {
      if (client && !(await chargeKv(kv, day, client))) return "capped";
      const counts = await readKvCounts(kv, day);
      counts[id] = (counts[id] ?? 0) + 1;
      await kv.put(countsKey(day), JSON.stringify(counts), { expirationTtl: TTL_SECONDS });
      return "counted";
    } catch (error) {
      console.error("click counter: KV write failed, counting in memory instead", error);
    }
  }

  // The day has to roll before the allowance is charged, or the reset would wipe the first
  // click's charge and hand the client one extra open.
  rollMemory(now);
  if (client && !chargeMemory(day, client)) return "capped";
  remember(id, now);
  return "counted";
}

/** The posts that earned the mark today, most opened first. */
export async function trendingToday(now: Date = new Date()): Promise<string[]> {
  const day = dayKey(now);
  const { db, kv } = stores();

  if (db) {
    try {
      await readyD1(db);
      const { results } = await db
        .prepare(
          `SELECT post_id, count FROM ${TABLE} WHERE day = ? AND count >= ? ORDER BY count DESC, post_id ASC LIMIT ?`,
        )
        .bind(day, TRENDING_MIN_CLICKS, TRENDING_TOP)
        .all<{ post_id: string; count: number }>();
      return topTrending((results ?? []).map((row) => [row.post_id, row.count] as const));
    } catch (error) {
      console.error("click counter: D1 read failed, using this instance's memory", error);
    }
  }

  if (kv) {
    try {
      return topTrending(Object.entries(await readKvCounts(kv, day)));
    } catch (error) {
      console.error("click counter: KV read failed, using this instance's memory", error);
    }
  }

  return memoryTrending(now);
}

const countsKey = (day: string) => `counts:${day}`;

/** KV keeps the day's counts as one small map, which is also what the ranking reads. */
async function readKvCounts(store: KVLike, day: string): Promise<Record<string, number>> {
  const raw = await store.get(countsKey(day));
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const counts: Record<string, number> = {};
    for (const [id, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (ID_RE.test(id) && typeof value === "number" && Number.isFinite(value)) counts[id] = value;
    }
    return counts;
  } catch {
    return {};
  }
}
