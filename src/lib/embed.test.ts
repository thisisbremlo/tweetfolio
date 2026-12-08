import { describe, expect, it } from "vitest";

import {
  EMBED_HEIGHT,
  EMBED_WIDTH,
  embedHtml,
  embedSnippet,
  embedUrl,
  oembedJson,
  type EmbedPost,
} from "@/lib/embed";

const post = (over: Partial<EmbedPost> = {}): EmbedPost => ({
  id: "42",
  url: "https://x.com/ada/status/42",
  text: "A card from the archive",
  authorName: "Ada",
  authorHandle: "ada",
  media: { type: "photo", src: "https://cdn.example/a.webp", poster: null, width: 4, height: 3 },
  ...over,
});

describe("the embed", () => {
  it("shows the card, its author and the way back to the archive", () => {
    const html = embedHtml("https://example.test/", [post()].map((p) => p)[0]!);

    expect(html.startsWith("<!doctype html>")).toBe(true);
    expect(html).toContain('<meta name="robots" content="noindex">');
    expect(html).toContain('<img src="https://cdn.example/a.webp"');
    expect(html).toContain("https://x.com/ada/status/42");
    // Links leave the frame rather than filling it.
    expect(html).toContain('target="_top"');
    expect(html).toContain('href="https://example.test/" target="_top"');
    expect(html).not.toContain("example.test//");
  });

  it("plays a clip muted and inline, with its poster", () => {
    const html = embedHtml(
      "https://example.test",
      post({
        media: {
          type: "video",
          src: "https://cdn.example/a.mp4",
          poster: "https://cdn.example/a.jpg",
          width: 16,
          height: 9,
        },
      }),
    );

    expect(html).toContain("<video");
    expect(html).toContain("autoplay muted loop playsinline");
    expect(html).toContain('poster="https://cdn.example/a.jpg"');
  });

  it("escapes what a post says, so an embed cannot run markup", () => {
    const html = embedHtml(
      "https://example.test",
      post({ text: '</script><script>alert(1)</script> & "quoted"' }),
    );

    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;/script&gt;");
    expect(html).toContain("&amp;");
    expect(html).toContain("&quot;quoted&quot;");
  });

  it("says a card is gone instead of showing an empty frame", () => {
    const html = embedHtml("https://example.test", null);

    expect(html).toContain("This card is not in the archive.");
    expect(html).not.toContain("<img");
    expect(html).toContain('href="https://example.test/"');
  });

  it("builds a snippet at the published host, with the size it states", () => {
    const snippet = embedSnippet("https://example.test/", "42");

    expect(embedUrl("https://example.test/", "42")).toBe("https://example.test/embed/42");
    expect(snippet).toContain('src="https://example.test/embed/42"');
    expect(snippet).toContain(`width="${EMBED_WIDTH}"`);
    expect(snippet).toContain(`height="${EMBED_HEIGHT}"`);
    expect(snippet).toContain('loading="lazy"');
  });

  it("answers oEmbed with the same numbers and the same snippet", () => {
    const answer = JSON.parse(oembedJson("https://example.test", post())) as Record<
      string,
      unknown
    >;

    expect(answer["version"]).toBe("1.0");
    expect(answer["type"]).toBe("rich");
    expect(answer["provider_url"]).toBe("https://example.test");
    expect(answer["author_url"]).toBe("https://x.com/ada");
    expect(answer["width"]).toBe(EMBED_WIDTH);
    expect(answer["height"]).toBe(EMBED_HEIGHT);
    expect(String(answer["html"])).toContain("https://example.test/embed/42");
  });
});
