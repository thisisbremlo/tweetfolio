/**
 * Counts one post's opens per day, so a post a lot of readers open can carry a mark.
 *
 * The count has to outlive a single server instance, so it goes to whichever store the
 * host offers — a D1 database or a KV namespace — and only falls back to this instance's
 * memory when neither binding is there (local dev, a host without storage). D1 is
 * preferred: the increment is one atomic upsert, where KV has to read, add and write
 * back. Nothing is kept past the day the count belongs to.
 */
import { bindingsEnv, isD1, isKV, type D1Like, type KVLike } from "./bindings.server";
import { isTrending, TRENDING_CLICKS } from "./trending";

const TABLE = "trending_clicks";

const ID_RE = /^\d{1,25}$/;
const TTL_SECONDS = 2 * 24 * 60 * 60;

const dayKey = (now: Date) => now.toISOString().slice(0, 10);

/* ------------------------------------------------------------------ memory fallback */

let memoryDay = "";
let memoryCounts = new Map<string, number>();

function remember(id: string, now: Date): void {
  const today = dayKey(now);
  if (today !== memoryDay) {
    memoryDay = today;
    memoryCounts = new Map();
  }
  memoryCounts.set(id, (memoryCounts.get(id) ?? 0) + 1);
}

function memoryTrending(now: Date): string[] {
  if (dayKey(now) !== memoryDay) return [];
  return [...memoryCounts].filter(([, count]) => isTrending(count)).map(([id]) => id);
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

/** The table is created on first use: the site has no migration step to hang it on. */
function readyD1(store: D1Like): Promise<void> {
  schema ??= store
    .prepare(
      `CREATE TABLE IF NOT EXISTS ${TABLE} (day TEXT NOT NULL, post_id TEXT NOT NULL, count INTEGER NOT NULL, PRIMARY KEY (day, post_id))`,
    )
    .run()
    .then(() => undefined)
    .catch((error: unknown) => {
      schema = null;
      throw error;
    });
  return schema;
}

/* ------------------------------------------------------------------ store */

/** Counts one open of a post. Anything that is not a post id is ignored. */
export async function recordClick(id: string, now: Date = new Date()): Promise<void> {
  if (!ID_RE.test(id)) return;
  const day = dayKey(now);
  const { db, kv } = stores();

  if (db) {
    try {
      await readyD1(db);
      await db
        .prepare(
          `INSERT INTO ${TABLE} (day, post_id, count) VALUES (?, ?, 1) ON CONFLICT(day, post_id) DO UPDATE SET count = count + 1`,
        )
        .bind(day, id)
        .run();
      return;
    } catch (error) {
      console.error("click counter: D1 write failed, counting in memory instead", error);
    }
  }

  if (kv) {
    try {
      const key = `clicks:${day}:${id}`;
      const count = Number((await kv.get(key)) ?? 0) + 1;
      await kv.put(key, String(count), { expirationTtl: TTL_SECONDS });
      if (isTrending(count)) {
        const setKey = `trending:${day}`;
        const marked = new Set(await readKvSet(kv, setKey));
        if (!marked.has(id)) {
          marked.add(id);
          await kv.put(setKey, JSON.stringify([...marked]), { expirationTtl: TTL_SECONDS });
        }
      }
      return;
    } catch (error) {
      console.error("click counter: KV write failed, counting in memory instead", error);
    }
  }

  remember(id, now);
}

/** The posts that reached the threshold today, in no particular order. */
export async function trendingToday(now: Date = new Date()): Promise<string[]> {
  const day = dayKey(now);
  const { db, kv } = stores();

  if (db) {
    try {
      await readyD1(db);
      const { results } = await db
        .prepare(`SELECT post_id FROM ${TABLE} WHERE day = ? AND count >= ?`)
        .bind(day, TRENDING_CLICKS)
        .all<{ post_id: string }>();
      return (results ?? []).map((row) => row.post_id);
    } catch (error) {
      console.error("click counter: D1 read failed, using this instance's memory", error);
    }
  }

  if (kv) {
    try {
      return await readKvSet(kv, `trending:${day}`);
    } catch (error) {
      console.error("click counter: KV read failed, using this instance's memory", error);
    }
  }

  return memoryTrending(now);
}

async function readKvSet(store: KVLike, key: string): Promise<string[]> {
  const raw = await store.get(key);
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}
