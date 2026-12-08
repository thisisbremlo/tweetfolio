import { afterEach, describe, expect, it } from "vitest";

import { attachBindings } from "@/lib/bindings.server";
import { withinSearchLimit } from "@/lib/search.server";
import { SEARCH_LIMIT } from "@/lib/site-search";

/** The part of a KV namespace the limiter uses. */
const store = (initial: Record<string, string> = {}) => {
  const values = new Map(Object.entries(initial));
  return {
    values,
    get: async (key: string) => values.get(key) ?? null,
    put: async (key: string, value: string) => {
      values.set(key, value);
    },
  };
};

const from = (address: string) =>
  new Request("https://tweetfolio.test/.well-known/search?q=motion", {
    headers: { "cf-connecting-ip": address },
  });

afterEach(() => attachBindings(null));

describe("the search limiter", () => {
  it("lets a request through when the host has no store to count in", async () => {
    attachBindings(null);

    expect(await withinSearchLimit(from("1.2.3.4"))).toBe(true);
  });

  it("counts one address up to its allowance, and another address separately", async () => {
    const kv = store();
    attachBindings({ ARCHIVE_KV: kv });

    for (let index = 0; index < SEARCH_LIMIT; index += 1) {
      expect(await withinSearchLimit(from("1.2.3.4"))).toBe(true);
    }
    expect(await withinSearchLimit(from("1.2.3.4"))).toBe(false);
    expect(await withinSearchLimit(from("5.6.7.8"))).toBe(true);
  });

  it("is not an outage when the counter cannot be read", async () => {
    attachBindings({
      ARCHIVE_KV: {
        get: async () => {
          throw new Error("kv is down");
        },
        put: async () => {},
      },
    });

    expect(await withinSearchLimit(from("1.2.3.4"))).toBe(true);
  });
});
