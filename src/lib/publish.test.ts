import { describe, expect, it } from "vitest";

import { PREVIEW_CHAR_LIMIT, previewContent } from "@/lib/publish.server";
import { type Preview, parsePreview, serializePreview } from "@/lib/preview-record";

const photo = (src: string) => ({ type: "photo" as const, src, poster: null, width: 1200, height: 800 });

const card = (items: Preview["items"], authorName = "Studio"): Preview => ({
  items,
  authorName,
  authorHandle: "studio",
  avatar: null,
  date: "2024-05-03T09:00:00.000Z",
});

/** What a full carousel of hosted pictures actually looks like. */
const hosted = (position: number) =>
  photo(
    `https://cdn.jsdelivr.net/gh/thisisbremlo/tweetfolio@main/media/studio/1893456789012345678/${position}-photo-9f2c1a4b.jpg`,
  );

describe("previewContent", () => {
  it("returns the record for a full carousel of hosted pictures", () => {
    const content = previewContent(card([hosted(1), hosted(2), hosted(3), hosted(4)]));
    expect(content.length).toBeLessThanOrEqual(PREVIEW_CHAR_LIMIT);
    expect(parsePreview(content)?.items).toHaveLength(4);
  });

  it("accepts a record of exactly the limit", () => {
    const empty = card([photo("a.jpg")], "");
    const room = PREVIEW_CHAR_LIMIT - serializePreview(empty).length;
    const content = previewContent(card([photo("a.jpg")], "a".repeat(room)));
    expect(content.length).toBe(PREVIEW_CHAR_LIMIT);
  });

  it("refuses a longer record with its length, instead of cutting it into nonsense", () => {
    const tooLong = card([photo("a".repeat(2000)), photo("b.jpg")]);
    expect(() => previewContent(tooLong)).toThrow(
      new RegExp(`record is ${serializePreview(tooLong).length} characters; Notion keeps ${PREVIEW_CHAR_LIMIT}`),
    );
  });
});
