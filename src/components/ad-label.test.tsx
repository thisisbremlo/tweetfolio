import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { AD_LABEL, AD_NOTE, AdLabel } from "@/components/ad-label";

// Radix measures its tooltip with a ResizeObserver; jsdom has none.
beforeAll(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

/** A card as the page draws it: the label sits inside the link that opens the sponsor. */
function Card({ focusable = true }: { focusable?: boolean }) {
  return (
    <a
      href="https://sponsor.example/"
      target="_blank"
      rel="noreferrer"
      aria-label={`Sponsor — ${AD_LABEL}`}
    >
      <AdLabel focusable={focusable} />
    </a>
  );
}

const badge = () => screen.getByText(AD_LABEL);

describe("AdLabel", () => {
  it("is a tab stop, so the note is not a mouse-only footnote", () => {
    render(<Card />);
    expect(badge()).toHaveAttribute("tabindex", "0");
  });

  it("opens the note when the label takes focus", async () => {
    render(<Card />);

    act(() => badge().focus());

    const note = await screen.findByRole("tooltip");
    expect(note).toHaveTextContent(AD_NOTE);
    expect(badge()).toHaveAccessibleDescription(AD_NOTE);
  });

  it("leaves the card a working link: the label is a span inside it, not a control", () => {
    render(<Card />);
    const link = badge().closest("a");

    expect(link).not.toBeNull();
    expect(link).toHaveAttribute("href", "https://sponsor.example/");

    // Activating the label runs the card's link, it does not swallow the click.
    let prevented: boolean | null = null;
    const onClick = (event: MouseEvent) => {
      prevented = event.defaultPrevented;
      event.preventDefault();
    };
    link!.addEventListener("click", onClick);
    act(() => badge().click());
    link!.removeEventListener("click", onClick);

    expect(prevented).toBe(false);
  });

  it("stays out of the tab order where it is only decoration", () => {
    render(<Card focusable={false} />);
    expect(badge()).not.toHaveAttribute("tabindex");
  });
});
