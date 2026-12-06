import { afterEach, describe, expect, it } from "vitest";

import { eventLabel, recordEvent } from "@/lib/events.server";

/** Just enough of a D1 database: the upsert this module sends, counted per row. */
function fakeD1() {
  const rows = new Map<string, number>();
  return {
    rows,
    prepare(sql: string) {
      let params: unknown[] = [];
      const self = {
        bind(...values: unknown[]) {
          params = values;
          return self;
        },
        async run() {
          if (!/^INSERT INTO events/i.test(sql)) return {};
          const [day, event, label] = params as [string, string, string];
          const key = `${day}|${event}|${label}`;
          rows.set(key, (rows.get(key) ?? 0) + 1);
          return {};
        },
        async all<T>() {
          return { results: [] as T[] };
        },
      };
      return self;
    },
  };
}

let pending: Promise<unknown>[] = [];

const bind = (env: unknown) => {
  const globals = globalThis as Record<string, unknown>;
  globals["__cloudflare_bindings__"] = env;
  globals["__cloudflare_context__"] = { waitUntil: (promise: Promise<unknown>) => pending.push(promise) };
};

afterEach(() => {
  const globals = globalThis as Record<string, unknown>;
  delete globals["__cloudflare_bindings__"];
  delete globals["__cloudflare_context__"];
  pending = [];
});

describe("eventLabel", () => {
  it("puts the properties in a stable order", () => {
    expect(eventLabel({ tag: "Type", cat: "Brand" })).toBe("cat=Brand&tag=Type");
  });

  it("leaves out empty properties and caps the length", () => {
    expect(eventLabel({ cat: "", q: "a".repeat(100) })).toHaveLength("q=".length + 40);
  });
});

describe("recordEvent", () => {
  it("counts the same interaction in one row", async () => {
    const db = fakeD1();
    bind({ DB: db });
    const day = new Date("2026-06-01T10:00:00.000Z");
    recordEvent("post_click", { tag: "Type" }, day);
    recordEvent("post_click", { tag: "Type" }, day);
    await Promise.all(pending);
    expect(db.rows.get("2026-06-01|post_click|tag=Type")).toBe(2);
  });

  it("keeps different interactions apart", async () => {
    const db = fakeD1();
    bind({ DB: db });
    recordEvent("filter", { view: "list" }, new Date("2026-06-02T10:00:00.000Z"));
    recordEvent("filter", { view: "grid" }, new Date("2026-06-02T10:00:00.000Z"));
    await Promise.all(pending);
    expect([...db.rows.keys()]).toEqual([
      "2026-06-02|filter|view=list",
      "2026-06-02|filter|view=grid",
    ]);
  });
});
