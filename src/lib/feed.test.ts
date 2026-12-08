import { describe, expect, it } from "vitest";

import { FEED_SIZE, feedXml, type FeedPost } from "@/lib/feed";

const post = (over: Partial<FeedPost> = {}): FeedPost => ({
  id: "1",
  text: "A post",
  authorName: "Ada",
  authorHandle: "ada",
  date: "2026-12-01T10:00:00.000Z",
  ...over,
});

const items = (xml: string) => [...xml.matchAll(/<item>/g)];

describe("the feed", () => {
  it("states its own address and the site it belongs to", () => {
    const xml = feedXml("https://example.test/", [post()]);

    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
    expect(xml).toContain('<rss version="2.0"');
    expect(xml).toContain(
      '<atom:link href="https://example.test/feed.xml" rel="self" type="application/rss+xml"/>',
    );
    // The trailing slash of the request must not double up in the channel link.
    expect(xml).toContain("<link>https://example.test/</link>");
    expect(xml).not.toContain("example.test//feed.xml");
  });

  it("points every item at the card in the wall", () => {
    const xml = feedXml("https://example.test", [post({ id: "42" })]);

    expect(xml).toContain("<link>https://example.test/#post-42</link>");
    expect(xml).toContain('<guid isPermaLink="false">https://example.test/#post-42</guid>');
  });

  it("lists the newest first and puts a post with no date last", () => {
    const xml = feedXml("https://example.test", [
      post({ id: "old", date: "2026-11-01T00:00:00.000Z" }),
      post({ id: "new", date: "2026-12-05T00:00:00.000Z" }),
      post({ id: "none", date: null }),
    ]);

    expect(xml.indexOf("post-new")).toBeLessThan(xml.indexOf("post-old"));
    expect(xml.indexOf("post-old")).toBeLessThan(xml.indexOf("post-none"));
    // A post with no date states none rather than inventing one.
    expect(xml.match(/<pubDate>/g)).toHaveLength(2);
  });

  it("dates an item the way RSS asks, and the channel with the archive's read time", () => {
    const xml = feedXml("https://example.test", [post()], "2026-12-08T17:50:00.000Z");

    expect(xml).toContain("<pubDate>Tue, 01 Dec 2026 10:00:00 GMT</pubDate>");
    expect(xml).toContain("<lastBuildDate>Tue, 08 Dec 2026 17:50:00 GMT</lastBuildDate>");
  });

  it("escapes what a post says, so the file stays XML", () => {
    const xml = feedXml("https://example.test", [
      post({ text: 'Design & <code> "quotes" — it\'s here' }),
    ]);

    expect(xml).toContain("&amp;");
    expect(xml).toContain("&lt;code&gt;");
    expect(xml).toContain("&quot;quotes&quot;");
    expect(xml).toContain("&apos;");
    expect(xml).not.toContain("<code>");
  });

  it("stops at the size a reader can catch up on", () => {
    const many = Array.from({ length: FEED_SIZE + 5 }, (_, index) =>
      post({ id: String(index), date: `2026-11-${String((index % 28) + 1).padStart(2, "0")}` }),
    );

    expect(items(feedXml("https://example.test", many))).toHaveLength(FEED_SIZE);
  });

  it("names an author it does not have without leaving the title blank", () => {
    const xml = feedXml("https://example.test", [post({ authorName: "", text: "" })]);

    expect(xml).toContain("<title>A post on tweetfolio</title>");
  });
});
