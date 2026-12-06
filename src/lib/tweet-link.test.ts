import { describe, expect, it } from "vitest";

import { statusId } from "@/lib/tweet-link";

describe("statusId", () => {
  it("reads the id out of the two spellings of a post link", () => {
    expect(statusId("https://x.com/studio/status/1234567890")).toBe("1234567890");
    expect(statusId("https://twitter.com/studio/status/1234567890?s=20")).toBe("1234567890");
    expect(statusId("https://mobile.twitter.com/studio/statuses/1234567890")).toBe("1234567890");
  });

  it("finds the link inside text someone pasted", () => {
    expect(statusId("look at this https://x.com/studio/status/1234567890 nice")).toBe("1234567890");
  });

  it("takes a bare id, since that is what an address bar sometimes gives", () => {
    expect(statusId(" 1234567890 ")).toBe("1234567890");
  });

  it("refuses anything that is not a post", () => {
    expect(statusId("https://x.com/studio")).toBeNull();
    expect(statusId("https://example.com/status/1234567890")).toBeNull();
    expect(statusId("")).toBeNull();
  });
});
