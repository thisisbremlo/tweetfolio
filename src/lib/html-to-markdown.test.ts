import { describe, expect, it } from "vitest";

import { htmlToMarkdown } from "@/lib/html-to-markdown";

describe("htmlToMarkdown", () => {
  it("keeps headings, paragraphs, links and pictures", () => {
    const md = htmlToMarkdown(
      '<h1>tweetfolio</h1><p>Made by <a href="https://bremlo.uk">bremlo</a>.</p><img src="/a.jpg" alt="A wall">',
    );
    expect(md).toBe("# tweetfolio\n\nMade by [bremlo](https://bremlo.uk).\n\n![A wall](/a.jpg)\n");
  });

  it("keeps a clip's own address, which its still cannot stand in for", () => {
    expect(htmlToMarkdown('<video src="/c.mp4" poster="/p.jpg"></video>')).toBe("/c.mp4\n");
  });

  it("puts a clip inside its post's link as text, because links do not nest", () => {
    expect(htmlToMarkdown('<a href="/post"><video src="/c.mp4"></video></a>')).toBe(
      "[/c.mp4](/post)\n",
    );
  });

  it("leaves out a subtree the page marks as chrome", () => {
    expect(
      htmlToMarkdown('<div data-markdown="skip"><div>All</div><div>Grid</div></div><p>Kept</p>'),
    ).toBe("Kept\n");
  });

  it("leaves out text that only exists to be announced", () => {
    expect(htmlToMarkdown('<p>Clip</p><span class="sr-only">1 of 4</span>')).toBe("Clip\n");
  });

  it("drops the parts that carry no reading", () => {
    const md = htmlToMarkdown(
      '<head><title>t</title><script>var a = 1;</script></head><style>p{}</style><svg><path d="M0 0"/></svg><p>Only this</p>',
    );
    expect(md).toBe("Only this\n");
  });

  it("gives back the characters React escaped", () => {
    expect(htmlToMarkdown("<p>a &amp; b &#39;c&#39;</p>")).toBe("a & b 'c'\n");
  });

  it("turns list items into bullets", () => {
    expect(htmlToMarkdown("<ul><li>One</li><li>Two</li></ul>")).toBe("- One\n- Two\n");
  });

  it("keeps a gap between words that only CSS had spaced", () => {
    expect(htmlToMarkdown('<p>Made by <a href="/a">ann</a><a href="/b">bob</a></p>')).toBe(
      "Made by [ann](/a) [bob](/b)\n",
    );
  });

  it("wraps a link around everything inside it", () => {
    expect(htmlToMarkdown('<a href="/p"><strong>Go</strong> there</a>')).toBe(
      "[**Go** there](/p)\n",
    );
  });

  it("keeps the text and address of a link the page never closed", () => {
    expect(htmlToMarkdown('<p><a href="/half">Half a link')).toBe("[Half a link](/half)\n");
  });

  it("gives a card the anchor a search result links to", () => {
    expect(htmlToMarkdown('<div data-anchor="post-1"><p>Card</p></div>')).toBe(
      '<a id="post-1"></a>\n\nCard\n',
    );
  });

  it("leaves no runs of blank lines or stray spaces", () => {
    expect(htmlToMarkdown("<div>  <p>one</p>  </div><div></div><div><p>two</p></div>")).toBe(
      "one\n\ntwo\n",
    );
  });
});
