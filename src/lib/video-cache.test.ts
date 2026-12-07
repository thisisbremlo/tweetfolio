import { beforeEach, describe, expect, it, vi } from "vitest";

const CLIP = "https://cdn.test/clip.mp4";

/** A fresh module per test: the cache is document-wide, and one test must not seed the next. */
async function freshCache() {
  vi.resetModules();
  return import("@/lib/video-cache");
}

function stubFetch(result: () => Promise<unknown>) {
  const fetch = vi.fn(result);
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

const okResponse = () => ({
  ok: true,
  status: 200,
  blob: async () => new Blob(["clip"], { type: "video/mp4" }),
});

beforeEach(() => {
  vi.unstubAllGlobals();
  let made = 0;
  Object.defineProperty(URL, "createObjectURL", {
    configurable: true,
    value: vi.fn(() => `blob:clip-${++made}`),
  });
});

describe("clip cache", () => {
  it("reads a clip once and hands the same blob to every later element", async () => {
    const fetch = stubFetch(async () => okResponse());
    const { cacheClip, cachedClip } = await freshCache();
    expect(cachedClip(CLIP)).toBeNull();

    await expect(cacheClip(CLIP)).resolves.toBe("blob:clip-1");
    expect(cachedClip(CLIP)).toBe("blob:clip-1");

    await expect(cacheClip(CLIP)).resolves.toBe("blob:clip-1");
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("joins a download that is already running instead of starting a second", async () => {
    let release: (value: unknown) => void = () => {};
    const gate = new Promise((resolve) => {
      release = resolve;
    });
    const fetch = stubFetch(() => gate);
    const { cacheClip } = await freshCache();

    const first = cacheClip(CLIP);
    const second = cacheClip(CLIP);
    release(okResponse());

    await expect(first).resolves.toBe("blob:clip-1");
    await expect(second).resolves.toBe("blob:clip-1");
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("forgets a clip that could not be read, so the next hover tries again", async () => {
    const fetch = stubFetch(async () => ({
      ok: false,
      status: 404,
      blob: async () => new Blob([]),
    }));
    const { cacheClip, cachedClip } = await freshCache();

    await expect(cacheClip(CLIP)).resolves.toBeNull();
    expect(cachedClip(CLIP)).toBeNull();

    await expect(cacheClip(CLIP)).resolves.toBeNull();
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("keeps two clips apart", async () => {
    stubFetch(async () => okResponse());
    const { cacheClip, cachedClip } = await freshCache();
    const other = "https://cdn.test/other.mp4";

    await cacheClip(CLIP);
    await cacheClip(other);

    expect(cachedClip(CLIP)).toBe("blob:clip-1");
    expect(cachedClip(other)).toBe("blob:clip-2");
  });
});
