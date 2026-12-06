import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ARCHIVE_KEY, ARCHIVE_TTL_MS, type StoredArchive } from "@/lib/archive-cache.server";
import type { Tweet } from "@/lib/tweets.server";

/**
 * What a cold instance costs: the whole Notion walk and nothing else — the cards travel in the
 * rows, so no preview request is made. These tests run the real fetchTweets against a stubbed
 * network and a fake KV, then throw the module state away to stand in for a fresh isolate.
 */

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
    async delete(key: string) {
      store.delete(key);
    },
  };
}

/* A row as /admin leaves it: the link, the words, and the card it hosted. */
const page = {
  properties: {
    Link: { type: "url", url: "https://x.com/studio/status/123" },
    Content: { type: "rich_text", rich_text: [{ plain_text: "A design post" }] },
    Preview: {
      type: "rich_text",
      rich_text: [
        {
          plain_text: JSON.stringify({
            media: {
              type: "photo",
              src: "https://cdn.jsdelivr.net/gh/o/r@main/media/123-ab.jpg",
              poster: null,
              width: 4,
              height: 3,
            },
            authorName: "Studio",
            authorHandle: "studio",
            avatar: null,
            date: null,
          }),
        },
      ],
    },
  },
};

const urlOf = (input: RequestInfo | URL) =>
  typeof input === "string" ? input : input instanceof URL ? input.href : input.url;

async function respond(input: RequestInfo | URL) {
  const url = urlOf(input);
  const json = (body: unknown) =>
    new Response(JSON.stringify(body), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  if (url.endsWith("/v1/search")) return json({ results: [{ id: "ds" }] });
  if (url.includes("/data_sources/ds/query")) {
    return json({ results: [page], has_more: false, next_cursor: null });
  }
  // The archive must not reach a third party: this throws if it ever does.
  throw new Error(`unexpected request: ${url}`);
}

const network = () => vi.fn(respond);

const fetchTweets = async () => (await import("@/lib/tweets.server")).fetchTweets();

const stored = (at: number, text = "From the stored copy", epoch = ""): string =>
  JSON.stringify({
    at,
    epoch,
    result: {
      tweets: [
        {
          id: "123",
          url: "https://x.com/studio/status/123",
          text,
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
        } satisfies Tweet,
      ],
      error: null,
      connected: true,
    },
  } satisfies StoredArchive);

let kv: ReturnType<typeof fakeKV>;
let pending: Promise<unknown>[];

beforeEach(() => {
  process.env["NOTION_API_KEY"] = "test-key";
  kv = fakeKV();
  pending = [];
  const globals = globalThis as Record<string, unknown>;
  globals["__cloudflare_bindings__"] = { TRENDING_KV: kv };
  globals["__cloudflare_context__"] = {
    waitUntil: (promise: Promise<unknown>) => pending.push(promise),
  };
  vi.resetModules();
});

afterEach(() => {
  delete (globalThis as Record<string, unknown>)["__cloudflare_bindings__"];
  delete (globalThis as Record<string, unknown>)["__cloudflare_context__"];
  delete process.env["NOTION_API_KEY"];
  vi.unstubAllGlobals();
});

describe("fetchTweets with a KV-backed archive", () => {
  it("stores what a cold start resolves, so the next instance does not ask again", async () => {
    const net = network();
    vi.stubGlobal("fetch", net);

    const first = await fetchTweets();
    expect(first.tweets[0]?.text).toBe("A design post");
    expect(first.tweets[0]?.media?.src).toBe(
      "https://cdn.jsdelivr.net/gh/o/r@main/media/123-ab.jpg",
    );
    expect(net).toHaveBeenCalledTimes(2); // Notion search and one page; the card came with it
    await Promise.all(pending);
    expect(kv.store.has(ARCHIVE_KEY)).toBe(true);

    // A fresh isolate: module state is gone, only KV survives.
    vi.resetModules();
    net.mockClear();

    const second = await fetchTweets();
    expect(second.tweets[0]?.text).toBe("A design post");
    expect(second.stale).toBeFalsy();
    expect(net).not.toHaveBeenCalled();
  });

  it("serves an expired copy right away and refreshes it behind the response", async () => {
    kv.store.set(ARCHIVE_KEY, stored(Date.now() - ARCHIVE_TTL_MS - 60_000, "Yesterday's copy"));
    // The network is held shut until the page has been answered, so a call that waited for
    // the refresh would never come back.
    let openNetwork = () => {};
    const shut = new Promise<void>((resolve) => {
      openNetwork = resolve;
    });
    const net = vi.fn(async (input: RequestInfo | URL) => {
      await shut;
      return respond(input);
    });
    vi.stubGlobal("fetch", net);

    const answer = await Promise.race([
      fetchTweets(),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("fetchTweets waited for the refresh")), 250),
      ),
    ]);
    expect(answer.tweets[0]?.text).toBe("Yesterday's copy");
    expect(answer.stale).toBeFalsy(); // still recent enough not to worry the reader
    expect(pending).toHaveLength(1); // the refresh was handed to waitUntil

    openNetwork();
    await Promise.all(pending);
    expect(net).toHaveBeenCalledTimes(2);
    expect(kv.store.get(ARCHIVE_KEY)).toContain("A design post");
  });

  it("announces a copy that is hours old", async () => {
    kv.store.set(ARCHIVE_KEY, stored(Date.now() - 7 * 60 * 60_000));
    vi.stubGlobal("fetch", network());

    const answer = await fetchTweets();
    expect(answer.stale).toBe(true);
    expect(answer.asOf).toBeTruthy();
    await Promise.all(pending);
  });

  it("ignores a copy a late refresh wrote back after an invalidation", async () => {
    vi.stubGlobal("fetch", network());
    await fetchTweets();
    await Promise.all(pending);

    const cache = await import("@/lib/archive-cache.server");
    const epoch = await cache.invalidateArchive();
    expect(epoch).toBeTruthy();
    // The race: a build that started before the invalidation finishes and stores its result.
    kv.store.set(ARCHIVE_KEY, stored(Date.now(), "Written by the late refresh"));

    vi.resetModules();
    const net = network();
    vi.stubGlobal("fetch", net);
    const answer = await fetchTweets();
    expect(answer.tweets[0]?.text).toBe("A design post");
    expect(net).toHaveBeenCalled();
  });

  it("notices an invalidation from another instance even while its own copy is fresh", async () => {
    vi.stubGlobal("fetch", network());
    await fetchTweets();
    await Promise.all(pending);

    const cache = await import("@/lib/archive-cache.server");
    await cache.invalidateArchive();

    const net = network();
    vi.stubGlobal("fetch", net);
    const answer = await fetchTweets();
    expect(answer.tweets[0]?.text).toBe("A design post");
    // A rebuild, not the fresh memory copy: the data source id is already resolved, so this is
    // the page query alone — and still no third-party request.
    expect(net).toHaveBeenCalled();
  });

  it("still renders the stored copy when Notion fails on a cold start", async () => {
    kv.store.set(ARCHIVE_KEY, stored(Date.now()));
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("nope", { status: 500 })),
    );

    const answer = await fetchTweets();
    expect(answer.tweets[0]?.text).toBe("From the stored copy");
    expect(answer.error).toBeNull();
  });
});
