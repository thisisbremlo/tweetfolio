import { describe, expect, it } from "vitest";

import {
  attachBindings,
  CLICKS_PER_CLIENT_PER_DAY,
  recordClick,
  trendingToday,
} from "@/lib/clicks.server";
import { TRENDING_MIN_CLICKS } from "@/lib/trending";

const at = (day: string) => new Date(`${day}T10:00:00.000Z`);

/** Just enough of a KV namespace: a string per key, TTL ignored. */
function fakeKV() {
  const store = new Map<string, string>();
  return {
    store,
    async get(key: string) {
      return store.get(key) ?? null;
    },
    async put(key: string, value: string) {
      store.set(key, value);
    },
  };
}

/** Just enough of a D1 database: the upserts, the RETURNING count and the ranking query. */
function fakeD1() {
  const clicks = new Map<string, number>();
  const guards = new Map<string, number>();
  const statement = (sql: string) => {
    let params: unknown[] = [];
    const self = {
      bind(...values: unknown[]) {
        params = values;
        return self;
      },
      async run() {
        if (/^INSERT INTO trending_clicks/i.test(sql)) {
          const [day, id] = params as [string, string];
          clicks.set(`${day}|${id}`, (clicks.get(`${day}|${id}`) ?? 0) + 1);
        }
        return {};
      },
      async all<T>() {
        if (/RETURNING count/i.test(sql)) {
          const [day, client] = params as [string, string];
          return { results: [{ count: guards.get(`${day}|${client}`) ?? 0 }] as T[] };
        }
        const [day, min, limit] = params as [string, number, number];
        const rows = [...clicks]
          .filter(([key, count]) => key.startsWith(`${day}|`) && count >= min)
          .map(([key, count]) => ({ post_id: key.split("|")[1] as string, count }))
          .sort((a, b) => b.count - a.count || a.post_id.localeCompare(b.post_id))
          .slice(0, limit);
        return { results: rows as T[] };
      },
    };
    return self;
  };
  return { clicks, guards, prepare: statement };
}

/** A D1 fake that also counts the guard table, as the real upsert does. */
function fakeD1WithGuards() {
  const base = fakeD1();
  const prepare = (sql: string) => {
    if (!/^INSERT INTO click_guards/i.test(sql)) return base.prepare(sql);
    let params: unknown[] = [];
    const self = {
      bind(...values: unknown[]) {
        params = values;
        return self;
      },
      async run() {
        const [day, client] = params as [string, string];
        base.guards.set(`${day}|${client}`, (base.guards.get(`${day}|${client}`) ?? 0) + 1);
        return {};
      },
      async all<T>() {
        const [day, client] = params as [string, string];
        const count = (base.guards.get(`${day}|${client}`) ?? 0) + 1;
        base.guards.set(`${day}|${client}`, count);
        return { results: [{ count }] as T[] };
      },
    };
    return self;
  };
  return { ...base, prepare };
}

const open = async (id: string, day: Date, times: number, client: string | null = null) => {
  for (let i = 0; i < times; i += 1) await recordClick(id, day, client);
};

describe("click counter", () => {
  // First on purpose: every other test binds explicitly, and once anything is bound the
  // module stops reading the global. This is the shape production runs in.
  it("reads the bindings the Cloudflare entry parks on the global", async () => {
    const db = fakeD1WithGuards();
    const globals = globalThis as { __env__?: unknown };
    globals.__env__ = { DB: db };
    try {
      await recordClick("777", at("2026-05-31"));
      expect(db.clicks.get("2026-05-31|777")).toBe(1);
    } finally {
      delete globals.__env__;
    }
  });

  it("counts in memory when the host offers no store", async () => {
    attachBindings(null);
    const day = at("2026-06-01");
    await open("111", day, 2);
    expect(await trendingToday(day)).toEqual([]);
  });

  it("marks the day's most opened posts once they clear the floor", async () => {
    attachBindings(undefined);
    const day = at("2026-06-02");
    await open("222", day, TRENDING_MIN_CLICKS);
    expect(await trendingToday(day)).toEqual(["222"]);
  });

  it("leaves a post below the floor unmarked", async () => {
    attachBindings(null);
    const day = at("2026-06-09");
    await open("901", day, TRENDING_MIN_CLICKS - 1, "a");
    expect(await trendingToday(day)).toEqual([]);
  });

  it("ranks the day and keeps only the top three", async () => {
    attachBindings(null);
    const day = at("2026-06-10");
    await open("1", day, 7);
    await open("2", day, 9);
    await open("3", day, 8);
    await open("4", day, 6);
    expect(await trendingToday(day)).toEqual(["2", "3", "1"]);
  });

  it("starts over when the day turns", async () => {
    attachBindings(null);
    await open("333", at("2026-06-03"), TRENDING_MIN_CLICKS);
    expect(await trendingToday(at("2026-06-04"))).toEqual([]);
  });

  it("ignores anything that is not a post id", async () => {
    attachBindings(null);
    const day = at("2026-06-05");
    for (const id of ["", "not-an-id", "12ab"]) await recordClick(id, day);
    expect(await trendingToday(day)).toEqual([]);
  });

  it("counts in D1 when the host binds one", async () => {
    const db = fakeD1WithGuards();
    attachBindings({ DB: db });
    const day = at("2026-06-06");
    await open("444", day, TRENDING_MIN_CLICKS);
    expect(db.clicks.get("2026-06-06|444")).toBe(TRENDING_MIN_CLICKS);
    expect(await trendingToday(day)).toEqual(["444"]);
    attachBindings(null);
  });

  it("stops counting one client after its daily allowance", async () => {
    attachBindings(null);
    const day = at("2026-06-11");
    const results = [];
    for (let i = 0; i < CLICKS_PER_CLIENT_PER_DAY + 2; i += 1) results.push(await recordClick("801", day, "a"));
    expect(results.filter((r) => r === "counted")).toHaveLength(CLICKS_PER_CLIENT_PER_DAY);
    expect(results.at(-1)).toBe("capped");
    // The allowance is under the floor, so one client alone can never mark a post.
    expect(await trendingToday(day)).toEqual([]);
    await recordClick("801", day, "b");
    expect(await trendingToday(day)).toEqual(["801"]);
  });

  it("caps in D1 too", async () => {
    const db = fakeD1WithGuards();
    attachBindings({ DB: db });
    const day = at("2026-06-12");
    await open("802", day, CLICKS_PER_CLIENT_PER_DAY + 3, "a");
    expect(db.clicks.get("2026-06-12|802")).toBe(CLICKS_PER_CLIENT_PER_DAY);
    attachBindings(null);
  });

  it("prefers D1 over KV when both are there", async () => {
    const db = fakeD1WithGuards();
    const kv = fakeKV();
    attachBindings({ DB: db, TRENDING_KV: kv });
    await open("666", at("2026-06-07"), 1);
    expect(db.clicks.get("2026-06-07|666")).toBe(1);
    expect(kv.store.size).toBe(0);
    attachBindings(null);
  });

  it("ranks from KV when only a namespace is bound", async () => {
    const kv = fakeKV();
    attachBindings({ TRENDING_KV: kv });
    const day = at("2026-06-08");
    await open("555", day, TRENDING_MIN_CLICKS);
    await open("556", day, TRENDING_MIN_CLICKS + 3);
    expect(await trendingToday(day)).toEqual(["556", "555"]);
    expect(kv.store.has("counts:2026-06-08")).toBe(true);
    attachBindings(null);
  });

  it("caps per client in KV as well", async () => {
    const kv = fakeKV();
    attachBindings({ TRENDING_KV: kv });
    const day = at("2026-06-13");
    await open("803", day, CLICKS_PER_CLIENT_PER_DAY + 2, "a");
    expect(kv.store.get("counts:2026-06-13")).toBe(JSON.stringify({ "803": CLICKS_PER_CLIENT_PER_DAY }));
    attachBindings(null);
  });

  it("counts without a client handle, since nothing can be capped then", async () => {
    attachBindings(null);
    const day = at("2026-06-14");
    await open("804", day, TRENDING_MIN_CLICKS + 2);
    expect(await trendingToday(day)).toEqual(["804"]);
  });
});
