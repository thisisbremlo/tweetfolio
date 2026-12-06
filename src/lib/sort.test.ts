import { describe, expect, it } from "vitest";

import {
  cleanAuthor,
  cleanSearch,
  matchesAuthor,
  orderPosts,
  parseSearch,
  SORT_OPTIONS,
} from "@/lib/filters";

const post = (id: string, date: string | null) => ({ id, date });

describe("cleanAuthor", () => {
  it("drops the @ people type along with a handle", () => {
    expect(cleanAuthor("  @figma ")).toBe("figma");
  });

  it("keeps an empty author empty", () => {
    expect(cleanAuthor("")).toBe("");
  });
});

describe("matchesAuthor", () => {
  it("matches a handle regardless of case", () => {
    expect(matchesAuthor({ authorHandle: "Figma" }, "figma")).toBe(true);
  });

  it("lets everything through when nobody is filtered", () => {
    expect(matchesAuthor({ authorHandle: "figma" }, "")).toBe(true);
  });

  it("turns down another author", () => {
    expect(matchesAuthor({ authorHandle: "figma" }, "bremlo")).toBe(false);
  });
});

const named = (id: string, date: string | null, authorName: string, featured = false) => ({
  ...post(id, date),
  authorName,
  featured,
});

describe("orderPosts", () => {
  const posts = [post("a", "2026-05-01"), post("b", null), post("c", "2026-06-01")];

  it("keeps the curator's order by default", () => {
    expect(orderPosts(posts, undefined, new Set()).map((p) => p.id)).toEqual(["a", "b", "c"]);
  });

  it("puts the newest first and the undated last", () => {
    expect(orderPosts(posts, "newest", new Set()).map((p) => p.id)).toEqual(["c", "a", "b"]);
  });

  it("puts the oldest first and still keeps the undated last", () => {
    expect(orderPosts(posts, "oldest", new Set()).map((p) => p.id)).toEqual(["a", "c", "b"]);
  });

  it("lifts today's marked posts without dropping the rest", () => {
    expect(orderPosts(posts, "trending", new Set(["b"])).map((p) => p.id)).toEqual(["b", "a", "c"]);
  });

  it("lifts the curator's featured posts to the top, each group in creation order", () => {
    const mixed = [
      named("a", null, "Zoe"),
      named("b", null, "Ada", true),
      named("c", null, "Mia"),
      named("d", null, "Bo", true),
    ];
    expect(orderPosts(mixed, "featured", new Set()).map((p) => p.id)).toEqual(["b", "d", "a", "c"]);
  });

  it("sorts by author, ignoring case and the posts without one", () => {
    const mixed = [
      named("a", null, "zoe"),
      named("b", null, ""),
      named("c", null, "Ada"),
      named("d", null, "Mia"),
    ];
    expect(orderPosts(mixed, "author-az", new Set()).map((p) => p.id)).toEqual([
      "c",
      "d",
      "a",
      "b",
    ]);
    expect(orderPosts(mixed, "author-za", new Set()).map((p) => p.id)).toEqual([
      "a",
      "d",
      "c",
      "b",
    ]);
  });

  it("reads names the way they are read, not byte by byte", () => {
    const mixed = [named("a", null, "Émile"), named("b", null, "Elif"), named("c", null, "Zoe")];
    expect(orderPosts(mixed, "author-az", new Set()).map((p) => p.id)).toEqual(["b", "a", "c"]);
  });

  it("leaves the caller's array alone", () => {
    const copy = [...posts];
    orderPosts(posts, "newest", new Set());
    expect(posts).toEqual(copy);
  });
});

describe("search params", () => {
  it("keeps a sort and an author in the URL", () => {
    expect(parseSearch({ sort: "newest", author: "@figma" })).toEqual({
      sort: "newest",
      author: "figma",
    });
  });

  it("carries every order the menu offers in the URL", () => {
    for (const { value } of SORT_OPTIONS) {
      const expected = value === "curated" ? {} : { sort: value };
      expect(parseSearch({ sort: value })).toEqual(expected);
    }
  });

  it("drops a sort it does not know", () => {
    expect(parseSearch({ sort: "alphabetical" })).toEqual({});
    expect(parseSearch({ sort: "" })).toEqual({});
  });

  it("does not put the default order in the URL", () => {
    expect(cleanSearch({ author: "" })).toEqual({});
  });

  it("offers the curator's order as the first option", () => {
    expect(SORT_OPTIONS[0]?.value).toBe("curated");
  });
});
