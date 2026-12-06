import { describe, expect, it } from "vitest";

import {
  ARCHIVE_KEY,
  ARCHIVE_STALE_MS,
  ARCHIVE_TTL_MS,
  clearArchive,
  readStoredArchive,
  storeArchive,
  type StoredArchive,
} from "@/lib/archive-cache.server";
import type { Tweet } from "@/lib/tweets.server";

/** Just enough of a KV namespace: the value per key and the TTL it was written with. */
function fakeKV() {
  const store = new Map<string, { value: string; expirationTtl?: number }>();
  return {
    store,
    async get(key: string) {
      return store.get(key)?.value ?? null;
    },
    async put(key: string, value: string, options?: { expirationTtl?: number }) {
      store.set(
        key,
        options?.expirationTtl === undefined
          ? { value }
          : { value, expirationTtl: options.expirationTtl },
      );
    },
    async delete(key: string) {
      store.delete(key);
    },
  };
}

const post: Tweet = {
  id: "123",
  url: "https://x.com/studio/status/123",
  text: "A design post",
  authorName: "Studio",
  authorHandle: "studio",
  avatar: null,
  date: null,
  tags: [],
  category: null,
  featured: false,
  degraded: false,
  media: { type: "photo", src: "a.jpg", poster: null, width: 4, height: 3 },
  items: [
    { type: "photo", src: "a.jpg", poster: null, width: 4, height: 3 },
    { type: "photo", src: "b.jpg", poster: null, width: 4, height: 3 },
  ],
};

const entry = (at: number): StoredArchive => ({
  at,
  result: { tweets: [post], error: null, connected: true },
});

const bind = (env: unknown) => {
  (globalThis as Record<string, unknown>)["__cloudflare_bindings__"] = env;
};

describe("archive cache", () => {
  it("round-trips the archive through KV and keeps it for two weeks", async () => {
    const kv = fakeKV();
    bind({ TRENDING_KV: kv });
    try {
      storeArchive(entry(1_700_000_000_000));
      await Promise.resolve();
      const stored = await readStoredArchive();
      expect(stored?.at).toBe(1_700_000_000_000);
      expect(stored?.result.tweets[0]?.text).toBe("A design post");
      const written = kv.store.get(ARCHIVE_KEY);
      expect(written?.expirationTtl).toBe(14 * 24 * 60 * 60);
    } finally {
      delete (globalThis as Record<string, unknown>)["__cloudflare_bindings__"];
    }
  });

  it("prefers a dedicated namespace and falls back to the shared one", async () => {
    const archive = fakeKV();
    const shared = fakeKV();
    bind({ ARCHIVE_KV: archive, TRENDING_KV: shared });
    try {
      storeArchive(entry(2));
      await Promise.resolve();
      expect(archive.store.has(ARCHIVE_KEY)).toBe(true);
      expect(shared.store.size).toBe(0);
    } finally {
      delete (globalThis as Record<string, unknown>)["__cloudflare_bindings__"];
    }
  });

  it("ignores a copy that is not the archive it wrote", async () => {
    const kv = fakeKV();
    bind({ TRENDING_KV: kv });
    try {
      kv.store.set(ARCHIVE_KEY, { value: "{not json" });
      expect(await readStoredArchive()).toBeNull();
      kv.store.set(ARCHIVE_KEY, { value: JSON.stringify({ at: "yesterday", result: {} }) });
      expect(await readStoredArchive()).toBeNull();
    } finally {
      delete (globalThis as Record<string, unknown>)["__cloudflare_bindings__"];
    }
  });

  it("has nothing to say without a store", async () => {
    bind(null);
    try {
      expect(await readStoredArchive()).toBeNull();
      storeArchive(entry(3));
    } finally {
      delete (globalThis as Record<string, unknown>)["__cloudflare_bindings__"];
    }
  });

  it("drops the copy so a deleted entry leaves the wall at once", async () => {
    const kv = fakeKV();
    bind({ TRENDING_KV: kv });
    try {
      storeArchive(entry(4));
      await Promise.resolve();
      expect(await readStoredArchive()).not.toBeNull();
      await expect(clearArchive()).resolves.toBe(true);
      expect(await readStoredArchive()).toBeNull();
    } finally {
      delete (globalThis as Record<string, unknown>)["__cloudflare_bindings__"];
    }
  });

  it("has nothing to clear without a store", async () => {
    bind(null);
    try {
      await expect(clearArchive()).resolves.toBe(false);
    } finally {
      delete (globalThis as Record<string, unknown>)["__cloudflare_bindings__"];
    }
  });

  it("keeps the freshness window well inside the point where a copy is announced", () => {
    expect(ARCHIVE_TTL_MS).toBeLessThan(ARCHIVE_STALE_MS);
  });
});
