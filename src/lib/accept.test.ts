import { describe, expect, it } from "vitest";

import { prefersMarkdown } from "@/lib/accept";

describe("prefersMarkdown", () => {
  it("takes an agent's plain markdown accept", () => {
    expect(prefersMarkdown("text/markdown")).toBe(true);
    expect(prefersMarkdown("text/markdown, text/html;q=0.9")).toBe(true);
  });

  it("keeps the page for a browser", () => {
    expect(prefersMarkdown("text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8")).toBe(
      false,
    );
    expect(prefersMarkdown("text/html, text/markdown;q=0.5")).toBe(false);
  });

  it("shows HTML to a request that states no preference", () => {
    expect(prefersMarkdown("*/*")).toBe(false);
    expect(prefersMarkdown(null)).toBe(false);
    expect(prefersMarkdown("")).toBe(false);
  });
});
