import { describe, expect, it } from "vitest";

import { parsePreview, previewFromTweet, serializePreview } from "@/lib/preview-record";

const tweet = (media: Record<string, unknown> | null) => ({
  text: "A post",
  created_timestamp: 1_714_729_200,
  author: { name: "Studio", screen_name: "studio", avatar_url: "https://pbs.twimg.com/avatar.jpg" },
  media,
});

describe("previewFromTweet", () => {
  it("keeps a photo with the size the post reports", () => {
    const preview = previewFromTweet(tweet({ photos: [{ url: "https://pbs.twimg.com/a.jpg", width: 1200, height: 800 }] }));
    expect(preview?.media).toEqual({
      type: "photo",
      src: "https://pbs.twimg.com/a.jpg",
      poster: null,
      width: 1200,
      height: 800,
    });
    expect(preview?.authorHandle).toBe("studio");
    expect(preview?.date).toBe(new Date(1_714_729_200 * 1000).toISOString());
  });

  it("keeps a clip's poster and falls back to 16:9 when the size is missing", () => {
    const preview = previewFromTweet(
      tweet({ videos: [{ url: "https://video.twimg.com/a.mp4", thumbnail_url: "https://pbs.twimg.com/p.jpg" }] }),
    );
    expect(preview?.media).toEqual({
      type: "video",
      src: "https://video.twimg.com/a.mp4",
      poster: "https://pbs.twimg.com/p.jpg",
      width: 16,
      height: 9,
    });
  });

  it("says nothing about a post with no picture or clip", () => {
    expect(previewFromTweet(tweet(null))).toBeNull();
  });

  it("treats a media object without a url as no media", () => {
    expect(previewFromTweet(tweet({ photos: [{ width: 4, height: 3 }] }))).toBeNull();
  });
});

describe("parsePreview", () => {
  const stored = serializePreview({
    media: { type: "photo", src: "https://cdn.jsdelivr.net/a.jpg", poster: null, width: 1200, height: 800 },
    authorName: "Studio",
    authorHandle: "studio",
    avatar: null,
    date: "2024-05-03T09:00:00.000Z",
  });

  it("reads back what serializePreview wrote", () => {
    const preview = parsePreview(stored);
    expect(preview?.media.src).toBe("https://cdn.jsdelivr.net/a.jpg");
    expect(preview?.authorName).toBe("Studio");
    expect(preview?.date).toBe("2024-05-03T09:00:00.000Z");
  });

  it("is a row without a preview, not a crash, when the column holds something else", () => {
    expect(parsePreview("not json")).toBeNull();
    expect(parsePreview("")).toBeNull();
    expect(parsePreview('{"media":{"type":"gif","src":"x"}}')).toBeNull();
    expect(parsePreview('{"media":{"type":"photo","src":""}}')).toBeNull();
  });

  it("fills a missing size with the ratio of its type", () => {
    const preview = parsePreview('{"media":{"type":"video","src":"https://cdn.jsdelivr.net/a.mp4"}}');
    expect(preview?.media.width).toBe(16);
    expect(preview?.media.height).toBe(9);
    expect(preview?.authorHandle).toBe("");
  });
});
