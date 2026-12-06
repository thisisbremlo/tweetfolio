import { describe, expect, it } from "vitest";

import { isVisualPost } from "@/lib/tweets.server";

describe("isVisualPost", () => {
  const photo = { type: "photo", src: "a.jpg", poster: null, width: 4, height: 3 };

  it("keeps a post with a photo", () => {
    expect(isVisualPost({ media: photo, degraded: false })).toBe(true);
  });

  it("keeps a post with a video", () => {
    expect(isVisualPost({ media: { ...photo, type: "video" }, degraded: false })).toBe(true);
  });

  it("drops a resolved post that is text only", () => {
    expect(isVisualPost({ media: null, degraded: false })).toBe(false);
  });

  it("keeps a degraded post, since a failed preview is not proof of text-only", () => {
    expect(isVisualPost({ media: null, degraded: true })).toBe(true);
  });
});
