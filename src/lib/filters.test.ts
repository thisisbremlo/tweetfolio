import { describe, expect, it } from "vitest";

import {
  cleanSearch,
  highlightSnippet,
  isPostLink,
  matchSnippet,
  matchesPost,
  nearWord,
  parseSearch,
  queryTokens,
  scorePost,
} from "@/lib/filters";

describe("filter search params", () => {
  it("drops values that do not change what is shown", () => {
    expect(cleanSearch({ tag: "All", cat: "All", q: "", view: "grid" })).toEqual({});
  });

  it("keeps a tag, category, query and list view", () => {
    expect(cleanSearch({ tag: "Motion", cat: "UI", q: "linear", view: "list" })).toEqual({
      tag: "Motion",
      cat: "UI",
      q: "linear",
      view: "list",
    });
  });

  it("reads raw params, trims them and drops anything off-schema", () => {
    expect(parseSearch({ tag: " Minimal ", cat: 42, q: "  grid  ", view: "list" })).toEqual({
      tag: "Minimal",
      q: "grid",
      view: "list",
    });
  });

  it("ignores a view that is not list", () => {
    expect(parseSearch({ view: "masonry" })).toEqual({});
    expect(parseSearch({ view: "grid" })).toEqual({});
  });

  it("caps a very long query", () => {
    expect(parseSearch({ q: "a".repeat(500) })["q"]).toHaveLength(120);
  });

  it("is stable when applied twice, so a parsed URL round-trips", () => {
    const once = parseSearch({ tag: "3D", cat: "Brand", q: "card", view: "list" });
    expect(parseSearch(once)).toEqual(once);
  });

  it("returns an empty search for an empty URL", () => {
    expect(parseSearch({})).toEqual({});
  });
});

describe("isPostLink", () => {
  it.each([
    "https://x.com/linear/status/1234567890123456789",
    "https://twitter.com/figma/status/1",
    "https://www.x.com/design/status/42?s=20",
    "http://mobile.twitter.com/design/status/7",
    "https://x.com/a/status/9",
  ])("accepts %s", (link) => {
    expect(isPostLink(link)).toBe(true);
  });

  it.each([
    ["empty input", ""],
    ["free text", "not a link"],
    ["another host", "https://example.com/status/123"],
    ["an x.com profile", "https://x.com/linear"],
    ["a status path with no id", "https://x.com/status/"],
    ["a non-numeric status id", "https://x.com/linear/status/notanumber"],
    ["a script url", "javascript:alert(1)"],
    ["a mail link", "mailto:hi@bremlo.uk"],
    ["a lookalike host", "https://x.com.evil.example/status/1"],
  ])("rejects %s", (_label, link) => {
    expect(isPostLink(link)).toBe(false);
  });

  it("ignores surrounding whitespace", () => {
    expect(isPostLink("  https://x.com/a/status/9  ")).toBe(true);
  });
});

describe("matchesPost", () => {
  const post = {
    text: "The onboarding flow in Linear is quick",
    authorName: "Figma",
    authorHandle: "figmadesign",
    tags: ["Minimal", "Thoughtful"],
    category: "Motion",
  };

  it("matches an empty query", () => {
    expect(matchesPost("", post)).toBe(true);
    expect(matchesPost("   ", post)).toBe(true);
  });

  it("matches words in the post text", () => {
    expect(matchesPost("onboarding", post)).toBe(true);
  });

  it("requires every word, wherever it appears", () => {
    expect(matchesPost("figma linear", post)).toBe(true);
    expect(matchesPost("figma gradients", post)).toBe(false);
  });

  it("matches the author name and the handle", () => {
    expect(matchesPost("figmadesign", post)).toBe(true);
    expect(matchesPost("@figmadesign", post)).toBe(true);
    expect(matchesPost("@figma", post)).toBe(true);
  });

  it("matches tags and the category", () => {
    expect(matchesPost("minimal", post)).toBe(true);
    expect(matchesPost("#thoughtful", post)).toBe(true);
    expect(matchesPost("motion", post)).toBe(true);
  });

  it("ignores case, accents and repeated spaces", () => {
    const accented = { ...post, text: "A café menu design" };
    expect(matchesPost("CAFE", accented)).toBe(true);
    expect(matchesPost("  cafe   menu ", accented)).toBe(true);
  });

  it("does not match a word that is absent", () => {
    expect(matchesPost("brutalist", post)).toBe(false);
  });
});

describe("matchSnippet", () => {
  const long = "one two three four five six seven eight nine ten";

  it("returns short text unchanged and collapses whitespace", () => {
    expect(matchSnippet("  hello   world \n", "hello")).toBe("hello world");
  });

  it("returns nothing for empty text", () => {
    expect(matchSnippet("", "anything")).toBe("");
  });

  it("windows long text around the first matched word", () => {
    const snippet = matchSnippet(long, "seven", 20);
    expect(snippet).toContain("seven");
    expect(snippet.startsWith("…")).toBe(true);
    expect(snippet.endsWith("…")).toBe(true);
    expect(snippet.length).toBeLessThanOrEqual(22);
  });

  it("centres on the earliest matching word", () => {
    expect(
      matchSnippet("alpha beta gamma delta epsilon zeta eta theta", "zeta gamma", 24),
    ).toContain("gamma");
  });

  it("falls back to the start when no word matches", () => {
    const snippet = matchSnippet(long, "zzz", 20);
    expect(snippet.startsWith("one two")).toBe(true);
    expect(snippet.endsWith("…")).toBe(true);
    expect(snippet).not.toContain("seven");
  });

  it("does not add a trailing ellipsis when the window reaches the end", () => {
    const snippet = matchSnippet("alpha beta gamma", "gamma", 12);
    expect(snippet).toContain("gamma");
    expect(snippet.endsWith("…")).toBe(false);
    expect(snippet.startsWith("…")).toBe(true);
  });
});

describe("highlightSnippet", () => {
  it("returns nothing for empty text", () => {
    expect(highlightSnippet("", "anything")).toEqual([]);
  });

  it("returns the whole snippet unflagged for an empty query", () => {
    expect(highlightSnippet("hello world", "")).toEqual([{ text: "hello world", match: false }]);
  });

  it("flags the matched word and nothing else", () => {
    expect(highlightSnippet("The onboarding flow in Linear is quick", "linear")).toEqual([
      { text: "The onboarding flow in ", match: false },
      { text: "Linear", match: true },
      { text: " is quick", match: false },
    ]);
  });

  it("ignores case when flagging", () => {
    const parts = highlightSnippet("The onboarding flow in Linear is quick", "LINEAR");
    expect(parts.filter((part) => part.match).map((part) => part.text)).toEqual(["Linear"]);
  });

  it("flags every word of a multi-word query", () => {
    const parts = highlightSnippet("The onboarding flow in Linear is quick", "onboarding linear");
    expect(parts.filter((part) => part.match).map((part) => part.text)).toEqual([
      "onboarding",
      "Linear",
    ]);
  });

  it("flags each repeated occurrence", () => {
    const parts = highlightSnippet("figma and figma", "figma");
    expect(parts.filter((part) => part.match)).toHaveLength(2);
  });

  it("merges overlapping occurrences into one run", () => {
    expect(highlightSnippet("aaaa", "aa")).toEqual([{ text: "aaaa", match: true }]);
  });

  it("leaves the snippet unflagged when no word matches", () => {
    expect(highlightSnippet("hello world", "zzz")).toEqual([{ text: "hello world", match: false }]);
  });

  it("always joins back to the snippet it renders", () => {
    const text = "one two three four five six seven eight nine ten";
    const parts = highlightSnippet(text, "seven", 20);
    expect(parts.map((part) => part.text).join("")).toBe(matchSnippet(text, "seven", 20));
    expect(parts.filter((part) => part.match).map((part) => part.text)).toEqual(["seven"]);
  });
});

describe("queryTokens", () => {
  it("strips the punctuation people paste with a handle", () => {
    expect(queryTokens("@figma,")).toEqual(["figma"]);
    expect(queryTokens("(linear)")).toEqual(["linear"]);
    expect(queryTokens("#Minimal!")).toEqual(["Minimal".toLowerCase()]);
  });
});

describe("nearWord", () => {
  it("treats a swapped pair, a dropped letter and a wrong letter as one edit", () => {
    expect(nearWord("figam", "figma")).toBe(true);
    expect(nearWord("figm", "figma")).toBe(true);
    expect(nearWord("fegma", "figma")).toBe(true);
  });

  it("refuses a word that is further away", () => {
    expect(nearWord("garden", "figma")).toBe(false);
    expect(nearWord("figmxx", "figma")).toBe(false);
  });
});

describe("scorePost", () => {
  const figma = {
    text: "A config panel for design teams",
    authorName: "Figma",
    authorHandle: "figmadesign",
    tags: ["UI", "Minimal"],
    category: "Product",
  };
  const garden = {
    text: "A fig grows in the garden",
    authorName: "Garden",
    authorHandle: "gardener",
    tags: ["Nature"],
    category: "Life",
  };

  it("scores nothing for an empty query", () => {
    expect(scorePost("", figma)).toBe(0);
    expect(scorePost("   ", figma)).toBe(0);
  });

  it("puts the author name above a word that only sits inside the text", () => {
    expect(scorePost("fig", figma)).toBeGreaterThan(scorePost("fig", garden));
  });

  it("puts a starting word above a mid-word hit", () => {
    const midWord = {
      ...figma,
      authorName: "Acme",
      authorHandle: "acme",
      text: "A reconfiguration for teams",
    };
    const startWord = {
      ...figma,
      authorName: "Acme",
      authorHandle: "acme",
      text: "Configure the panel",
    };
    expect(scorePost("config", startWord)).toBeGreaterThan(scorePost("config", midWord));
  });

  it("ranks a tag and a category", () => {
    expect(scorePost("minimal", figma)).toBeGreaterThan(0);
    expect(scorePost("product", figma)).toBeGreaterThan(0);
  });

  it("still requires every word", () => {
    expect(scorePost("figma garden", figma)).toBe(0);
  });

  it("finds a name typed with one letter out of place", () => {
    expect(nearWord("figam", "figma")).toBe(true);
    expect(scorePost("figam", figma)).toBeGreaterThan(0);
  });

  it("gives a multi-word phrase a bonus over the words apart", () => {
    const apart = { ...figma, text: "a panel that is all config" };
    expect(scorePost("config panel", figma)).toBeGreaterThan(scorePost("config panel", apart));
  });

  it("keeps matchesPost in step with the score", () => {
    expect(matchesPost("figma", figma)).toBe(true);
    expect(matchesPost("brutalist", figma)).toBe(false);
    expect(matchesPost("", figma)).toBe(true);
  });
});
