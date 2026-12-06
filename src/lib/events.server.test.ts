import { afterEach, describe, expect, it, vi } from "vitest";

import { eventLabel, recordEvent } from "@/lib/events.server";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("eventLabel", () => {
  it("puts the properties in a stable order", () => {
    expect(eventLabel({ tag: "Type", cat: "Brand" })).toBe("cat=Brand&tag=Type");
  });

  it("leaves out empty properties and caps the length", () => {
    expect(eventLabel({ cat: "", q: "a".repeat(100) })).toHaveLength("q=".length + 40);
  });
});

describe("recordEvent", () => {
  const line = (spy: { mock: { calls: unknown[][] } }) =>
    JSON.parse(String(spy.mock.calls[0]?.[0]).replace(/^\[event\] /, ""));

  it("writes one line with the event, its properties and the time", () => {
    const spy = vi.spyOn(console, "log").mockImplementation(() => {});
    recordEvent("filter", { view: "list" }, new Date("2026-06-01T10:00:00.000Z"));
    expect(spy).toHaveBeenCalledTimes(1);
    expect(line(spy as never)).toEqual({
      event: "filter",
      props: { view: "list" },
      at: "2026-06-01T10:00:00.000Z",
    });
  });

  it("leaves the reader and their free text out of it", () => {
    const spy = vi.spyOn(console, "log").mockImplementation(() => {});
    recordEvent("search", { q: "brutalist", view: "grid" });
    expect(String(spy.mock.calls[0]?.[0])).not.toMatch(/address|ip|session/i);
  });
});
