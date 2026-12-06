import { describe, expect, it } from "vitest";

import { cleanSearch, isPostLink, parseSearch } from "@/lib/filters";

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
