import { describe, expect, it } from "vitest";

import { attachBindings, recordClick, trendingToday } from "@/lib/clicks.server";
import { isTrending, TRENDING_CLICKS } from "@/lib/trending";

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

/** Just enough of a D1 database: the upsert and the count query this module sends. */
function fakeD1() {
  const rows = new Map<string, number>();
  const key = (day: string, id: string) => `${day}|${id}`;
  const statement = (sql: string) => {
    let params: unknown[] = [];
    const self = {
      bind(...values: unknown[]) {
        params = values;
        return self;
      },
      async run() {
        if (!/^INSERT INTO/i.test(sql)) return {};
        const [day, id] = params as [string, string];
        if (day === undefined || id === undefined) return {};
        rows.set(key(day, id), (rows.get(key(day, id)) ?? 0) + 1);
        return {};
      },
      async all<T>() {
        const [day, min] = params as [string, number];
        const results = [...rows]
          .filter(([row, count]) => row.startsWith(`${day}|`) && count >= min)
          .map(([row]) => ({ post_id: row.split("|")[1] }));
        return { results: results as T[] };
      },
    };
    return self;
  };
  return { rows, prepare: statement };
}

const openTimes = async (id: string, day: Date, times: number) => {
  for (let i = 0; i < times; i += 1) await recordClick(id, day);
};

describe("isTrending", () => {
  it("marks a post only once it reaches the threshold", () => {
    expect(isTrending(TRENDING_CLICKS - 1)).toBe(false);
    expect(isTrending(TRENDING_CLICKS)).toBe(true);
    expect(isTrending(TRENDING_CLICKS + 120)).toBe(true);
  });

  it("treats a post nobody opened as not trending", () => {
    expect(isTrending(undefined)).toBe(false);
    expect(isTrending(0)).toBe(false);
  });
});

describe("click counter", () => {
  // First on purpose: every other test binds explicitly, and once anything is bound the
  // module stops reading the global. This is the shape production runs in.
  it("reads the bindings the Cloudflare entry parks on the global", async () => {
    const db = fakeD1();
    const globals = globalThis as { __env__?: unknown };
    globals.__env__ = { DB: db };
    try {
      await openTimes("777", at("2026-05-31"), 1);
      expect(db.rows.get("2026-05-31|777")).toBe(1);
    } finally {
      delete globals.__env__;
    }
  });

  it("counts in memory when the host offers no store", async () => {
    attachBindings(null);
    const day = at("2026-06-01");
    await openTimes("111", day, 2);
    expect(await trendingToday(day)).toEqual([]);
  });

  it("marks a post in memory once it reaches the threshold", async () => {
    attachBindings(undefined);
    const day = at("2026-06-02");
    await openTimes("222", day, TRENDING_CLICKS);
    expect(await trendingToday(day)).toEqual(["222"]);
  });

  it("starts over when the day turns", async () => {
    attachBindings(null);
    await openTimes("333", at("2026-06-03"), TRENDING_CLICKS);
    expect(await trendingToday(at("2026-06-04"))).toEqual([]);
  });

  it("ignores anything that is not a post id", async () => {
    attachBindings(null);
    const day = at("2026-06-05");
    for (const id of ["", "not-an-id", "12ab"]) await recordClick(id, day);
    expect(await trendingToday(day)).toEqual([]);
  });

  it("counts in D1 when the host binds one", async () => {
    const db = fakeD1();
    attachBindings({ DB: db });
    const day = at("2026-06-06");
    await openTimes("444", day, TRENDING_CLICKS);
    expect(db.rows.get("2026-06-06|444")).toBe(TRENDING_CLICKS);
    expect(await trendingToday(day)).toEqual(["444"]);
    attachBindings(null);
  });

  it("prefers D1 over KV when both are there", async () => {
    const db = fakeD1();
    const kv = fakeKV();
    attachBindings({ DB: db, TRENDING_KV: kv });
    await openTimes("666", at("2026-06-07"), 1);
    expect(db.rows.get("2026-06-07|666")).toBe(1);
    expect(kv.store.size).toBe(0);
    attachBindings(null);
  });

  it("marks a post only after the threshold when only KV is bound", async () => {
    const kv = fakeKV();
    attachBindings({ TRENDING_KV: kv });
    const day = at("2026-06-08");
    await openTimes("555", day, TRENDING_CLICKS - 1);
    expect(await trendingToday(day)).toEqual([]);
    await openTimes("555", day, 1);
    expect(await trendingToday(day)).toEqual(["555"]);
    attachBindings(null);
  });
});
