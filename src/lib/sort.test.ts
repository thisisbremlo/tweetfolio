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

describe("orderPosts", () => {
  const posts = [post("a", "2026-05-01"), post("b", null), post("c", "2026-06-01")];

  it("keeps the curator's order by default", () => {
    expect(orderPosts(posts, undefined, new Set()).map((p) => p.id)).toEqual(["a", "b", "c"]);
  });

  it("puts the newest first and the undated last", () => {
    expect(orderPosts(posts, "newest", new Set()).map((p) => p.id)).toEqual(["c", "a", "b"]);
  });

  it("lifts today's marked posts without dropping the rest", () => {
    expect(orderPosts(posts, "trending", new Set(["b"])).map((p) => p.id)).toEqual(["b", "a", "c"]);
  });

  it("leaves the caller's array alone", () => {
    const copy = [...posts];
    orderPosts(posts, "newest", new Set());
    expect(posts).toEqual(copy);
  });
});

describe("search params", () => {
  it("keeps a sort and an author in the URL", () => {
    expect(parseSearch({ sort: "newest", author: "@figma" })).toEqual({ sort: "newest", author: "figma" });
  });

  it("drops a sort it does not know", () => {
    expect(parseSearch({ sort: "alphabetical" })).toEqual({});
  });

  it("does not put the default order in the URL", () => {
    expect(cleanSearch({ author: "" })).toEqual({});
  });

  it("offers the curator's order as the first option", () => {
    expect(SORT_OPTIONS[0]?.value).toBe("curated");
  });
});
