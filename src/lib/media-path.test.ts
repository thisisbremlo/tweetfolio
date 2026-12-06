import { describe, expect, it } from "vitest";

import { authorSlug, mediaFile, mediaFolder } from "@/lib/media-path";

describe("authorSlug", () => {
  it("lower-cases the handle, since the path is also a URL", () => {
    expect(authorSlug("Studio")).toBe("studio");
    expect(authorSlug("  Bremlo_ ")).toBe("bremlo_");
  });

  it("drops anything that would make a bad directory name", () => {
    expect(authorSlug("a/b c.d")).toBe("abcd");
  });

  it("has somewhere to put a post whose author is unknown", () => {
    expect(authorSlug("")).toBe("unknown");
    expect(authorSlug("///")).toBe("unknown");
  });
});

describe("mediaFolder", () => {
  it("puts each post in its own folder under its author", () => {
    expect(mediaFolder("Studio", "1893456789012345678")).toBe("media/studio/1893456789012345678");
  });

  it("keeps two posts by the same author apart", () => {
    const first = mediaFolder("studio", "111");
    const second = mediaFolder("studio", "222");
    expect(first).not.toBe(second);
    expect(first.startsWith("media/studio/")).toBe(true);
    expect(second.startsWith("media/studio/")).toBe(true);
  });
});

describe("mediaFile", () => {
  it("names the role and the fingerprint inside the post's folder", () => {
    const folder = mediaFolder("Studio", "111");
    expect(mediaFile(folder, "photo", "9f2c1a4b", "jpg")).toBe("media/studio/111/photo-9f2c1a4b.jpg");
    expect(mediaFile(folder, "poster", "77de01c3", "jpg")).toBe("media/studio/111/poster-77de01c3.jpg");
  });

  it("keeps a clip and its poster side by side, not on top of each other", () => {
    const folder = mediaFolder("studio", "111");
    expect(mediaFile(folder, "video", "aaaa1111", "mp4")).not.toBe(mediaFile(folder, "poster", "aaaa1111", "jpg"));
  });
});
