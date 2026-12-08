import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { AuthorLabel } from "@/components/author-label";

afterEach(cleanup);

describe("the author label", () => {
  it("shows the name and keeps the handle in the same cell", () => {
    const { container } = render(<AuthorLabel name="Ada Lovelace" handle="ada" />);
    const box = container.firstElementChild as HTMLElement;

    expect(box.textContent).toBe("Ada Lovelace@ada");
    /* Both layers share one grid cell, so the box is as wide as the wider of the two and a long
     * handle is not clipped to a short name. */
    expect(box.className).toContain("grid");
    expect(box.lastElementChild?.className).toContain("col-start-1");
    expect(box.lastElementChild?.className).not.toContain("absolute");
  });

  it("puts the handle on its own line below the name on a phone", () => {
    const { container } = render(<AuthorLabel name="Ada" handle="ada" />);
    const handle = container.querySelector("[aria-hidden='true']") as HTMLElement;

    // Two rows on a phone, one row with the swap from the small breakpoint up.
    expect(handle.className).toContain("row-start-2");
    expect(handle.className).toContain("sm:row-start-1");
    expect(handle.className).toContain("text-muted-foreground");
    expect(handle.className).not.toContain(" opacity-0");
    expect(handle.className).toContain("sm:opacity-0");
  });

  it("leaves the handle out of a screen reader's reading", () => {
    const { container } = render(<AuthorLabel name="Ada Lovelace" handle="ada" />);

    expect(container.querySelector("[aria-hidden='true']")?.textContent).toBe("@ada");
  });

  it("swaps on hover and on keyboard focus, and not with reduced motion", () => {
    const { container } = render(<AuthorLabel name="Ada Lovelace" handle="ada" />);
    const [name, handle] = [...container.querySelectorAll("span > span")] as HTMLElement[];

    for (const layer of [name, handle]) {
      // The swap belongs to the pointer and to the keyboard, not to a phone that cannot hover.
      expect(layer?.className).toContain("sm:group-hover/author:");
      expect(layer?.className).toContain("sm:group-focus-visible/author:");
      expect(layer?.className).toContain("motion-reduce:transition-none");
      /* The movement is the `translate` property in Tailwind v4, so that is what has to be
       * transitioned; `transform` would leave the slide to jump. */
      expect(layer?.className).toContain("transition-[translate,opacity]");
      expect(layer?.className).not.toContain("transition-[transform");
    }
  });

  it("renders a name alone when the post has no handle", () => {
    const { container } = render(<AuthorLabel name="Ada Lovelace" handle="" />);

    expect(container.textContent).toBe("Ada Lovelace");
    expect(container.querySelector("[aria-hidden='true']")).toBeNull();
  });
});
