import { describe, expect, it } from "vitest";

import { isVisualPost, rowFromPage } from "@/lib/tweets.server";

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

describe("rowFromPage", () => {
  const rich = (plain: string) => ({ type: "rich_text", rich_text: [{ plain_text: plain }] });
  const page = (properties: Record<string, unknown>) =>
    ({ properties }) as { properties: Record<string, Record<string, unknown>> };
  const link = { type: "url", url: "https://x.com/studio/status/123" };

  it("takes the post's words from a property named for them", () => {
    const row = rowFromPage(page({
      Link: link,
      Notes: rich("A far longer note that is not the post at all, just bookkeeping."),
      Content: rich("The post itself."),
    }));
    expect(row?.text).toBe("The post itself.");
  });

  it("falls back to the longest text that is not the link", () => {
    const row = rowFromPage(page({ Link: link, Notes: rich("short"), Description: rich("the longest text here") }));
    expect(row?.text).toBe("the longest text here");
  });

  it("never reads the link column as the post's words", () => {
    const row = rowFromPage(page({ Link: link, Post: rich("https://x.com/studio/status/123") }));
    expect(row?.text).toBe("");
  });

  it("still needs a post link", () => {
    expect(rowFromPage(page({ Content: rich("no link here") }))).toBeNull();
  });

  const box = (checked: boolean) => ({ type: "checkbox", checkbox: checked });

  it("keeps a post in the fan when the curator checks the Fan box", () => {
    expect(rowFromPage(page({ Link: link, Fan: box(true) }))?.featured).toBe(true);
  });

  it("ignores a checkbox that is not the fan's", () => {
    expect(rowFromPage(page({ Link: link, Published: box(true) }))?.featured).toBe(false);
  });

  it("reads the curator's date, whatever the property is called", () => {
    const dated = { type: "date", date: { start: "2024-05-01" } };
    expect(rowFromPage(page({ Link: link, Added: dated }))?.date).toBe("2024-05-01");
  });

  it("leaves the date empty when the row has none, so the post's own date stands", () => {
    expect(rowFromPage(page({ Link: link, Date: { type: "date", date: null } }))?.date).toBeNull();
  });
});
