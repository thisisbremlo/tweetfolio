/**
 * Counts one post's opens per day, so a post a lot of readers open can carry a mark.
 *
 * The count has to outlive a single server instance, so it goes to whichever store the
 * host offers — a D1 database or a KV namespace — and only falls back to this instance's
 * memory when neither binding is there (local dev, a host without storage). D1 is
 * preferred: the increment is one atomic upsert, where KV has to read, add and write
 * back. Nothing is kept past the day the count belongs to.
 */
import { isTrending, TRENDING_CLICKS } from "./trending";

const TABLE = "trending_clicks";

/** The part of Cloudflare's KV API this module uses. */
type KVLike = {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
};

/** The part of Cloudflare's D1 API this module uses. */
type D1Statement = {
  bind(...values: unknown[]): D1Statement;
  run(): Promise<unknown>;
  all<T = unknown>(): Promise<{ results?: T[] }>;
};
type D1Like = { prepare(sql: string): D1Statement };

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

let kv: KVLike | null = null;
let db: D1Like | null = null;
let schema: Promise<void> | null = null;
const UNBOUND = Symbol("unbound");
let boundEnv: unknown = UNBOUND;
let explicitEnv: unknown;
let explicit = false;

const isKV = (value: unknown): value is KVLike => {
  const candidate = value as Partial<KVLike> | null | undefined;
  return !!candidate && typeof candidate.get === "function" && typeof candidate.put === "function";
};

const isD1 = (value: unknown): value is D1Like => {
  const candidate = value as Partial<D1Like> | null | undefined;
  return !!candidate && typeof candidate.prepare === "function";
};

/**
 * The bindings of the running Worker. A Worker only receives them as an argument to its
 * fetch handler, so they are picked up from `globalThis`: the entry nitro generates parks
 * them there itself on Workers (`__env__`), and the plugin in `server/plugins` does the
 * same for Pages, where nitro keeps them on the request instead.
 *
 * `attachBindings` is the explicit form: tests use it, and a host that hands its bindings
 * over some other way can too. Passing null means "this deployment has no store".
 * Names: DB (or TRENDING_DB) for D1, TRENDING_KV (or KV) for KV.
 */
export function attachBindings(env: unknown): void {
  explicit = true;
  explicitEnv = env;
  boundEnv = UNBOUND;
}

/** Written by `server/plugins/cloudflare-bindings.ts` on hosting that does not set `__env__`. */
const ENV_KEY = "__cloudflare_bindings__";

function platformEnv(): unknown {
  const globals = globalThis as Record<string, unknown>;
  return globals[ENV_KEY] ?? globals["__env__"];
}

function stores(): { db: D1Like | null; kv: KVLike | null } {
  const env = explicit ? explicitEnv : platformEnv();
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
