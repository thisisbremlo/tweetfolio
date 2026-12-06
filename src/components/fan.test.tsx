import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Fan, HOVER_DWELL } from "@/components/fan";
import type { HeroItem } from "@/lib/hero";

// The fan reports the openings it causes; nothing here should reach a server.
vi.mock("@/lib/analytics", () => ({ track: vi.fn() }));

const card = (key: string, kind: HeroItem["kind"] = "post"): HeroItem => ({
  key,
  kind,
  href: `https://example.com/${key}`,
  image: `/img/${key}.png`,
  label: key,
  mark: false,
});

/** The paid card sits in the middle; the four around it are posts. */
const items: (HeroItem | undefined)[] = [card("a"), card("b"), card("sponsor", "sponsor"), card("d"), card("e")];

/**
 * React answers onPointerEnter and onPointerLeave from the browser's pointerover/pointerout pair,
 * so the tests send those, with the pointerType the component branches on.
 */
function pointer(type: "pointerover" | "pointerout" | "pointermove", target: Element, pointerType: "mouse" | "touch") {
  const event = new Event(type, { bubbles: true, cancelable: true });
  Object.defineProperty(event, "pointerType", { value: pointerType });
  Object.defineProperty(event, "relatedTarget", { value: document.body });
  target.dispatchEvent(event);
}

const tiles = (root: HTMLElement) => [...root.querySelectorAll<HTMLElement>(".fan-tile")];
/** What each slot shows, left to right: the href of the card, or "empty" for a placeholder. */
const slots = (root: HTMLElement) =>
  tiles(root).map((tile) => tile.getAttribute("href")?.replace("https://example.com/", "") ?? "empty");
const centered = (root: HTMLElement) => tiles(root).find((tile) => tile.hasAttribute("data-center"));
const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  cleanup();
});

describe("Fan hover", () => {
  it("waits for the pointer to rest before it rearranges", () => {
    const { container } = render(<Fan items={items} />);
    expect(slots(container)).toEqual(["a", "b", "sponsor", "d", "e"]);

    act(() => pointer("pointerover", tiles(container)[0]!, "mouse"));
    wait(HOVER_DWELL - 1);
    // Crossing a tile on the way somewhere else must not shuffle the fan under the pointer.
    expect(slots(container)).toEqual(["a", "b", "sponsor", "d", "e"]);

    wait(1);
    expect(slots(container)).toEqual(["sponsor", "b", "a", "d", "e"]);
    expect(centered(container)?.getAttribute("href")).toBe("https://example.com/a");
  });

  it("gives the middle to the tile and the left slot to the tile that held it", () => {
    const { container } = render(<Fan items={items} />);

    act(() => pointer("pointerover", tiles(container)[1]!, "mouse"));
    wait(HOVER_DWELL);

    expect(slots(container)).toEqual(["a", "sponsor", "b", "d", "e"]);
    expect(tiles(container)[1]?.hasAttribute("data-center")).toBe(false);
    expect(tiles(container)[2]?.hasAttribute("data-center")).toBe(true);
  });

  it("stays put until the pointer actually moves, not just because a tile slid under it", () => {
    const { container } = render(<Fan items={items} />);
    const stage = tiles(container)[0]!.parentElement!;

    act(() => pointer("pointerover", tiles(container)[0]!, "mouse"));
    wait(HOVER_DWELL);
    expect(centered(container)?.getAttribute("href")).toBe("https://example.com/a");

    // The swap has just put another tile under the pointer. Its hover must not swap back, however
    // long the pointer stays there: that is the buzzing.
    act(() => pointer("pointerover", tiles(container)[4]!, "mouse"));
    wait(HOVER_DWELL * 4);
    expect(centered(container)?.getAttribute("href")).toBe("https://example.com/a");

    // A real move is what re-arms the hover.
    act(() => pointer("pointermove", stage, "mouse"));
    act(() => pointer("pointerover", tiles(container)[4]!, "mouse"));
    wait(HOVER_DWELL);
    expect(centered(container)?.getAttribute("href")).toBe("https://example.com/e");
  });

  it("brings a focused tile forward without a click", () => {
    const { container } = render(<Fan items={items} />);

    act(() => (tiles(container)[0] as HTMLAnchorElement).focus());

    expect(centered(container)?.getAttribute("href")).toBe("https://example.com/a");
  });

  it("walks the row with the arrow keys", () => {
    const { container } = render(<Fan items={items} />);
    const edge = tiles(container)[0] as HTMLAnchorElement;
    act(() => edge.focus());

    act(() => {
      edge.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    });

    expect(document.activeElement?.getAttribute("href")).toBe("https://example.com/d");
    expect(centered(container)?.getAttribute("href")).toBe("https://example.com/d");
  });

  it("hands the middle back when the focus leaves the fan", () => {
    const { container } = render(<Fan items={items} />);
    const edge = tiles(container)[0] as HTMLAnchorElement;
    act(() => edge.focus());
    expect(centered(container)?.getAttribute("href")).toBe("https://example.com/a");

    act(() => {
      edge.dispatchEvent(new FocusEvent("focusout", { bubbles: true, relatedTarget: null }));
    });

    expect(centered(container)?.getAttribute("href")).toBe("https://example.com/sponsor");
  });

  it("leaves the middle alone when the pointer is a tap", () => {
    const { container } = render(<Fan items={items} />);

    act(() => pointer("pointerover", tiles(container)[0]!, "touch"));
    wait(HOVER_DWELL * 3);

    expect(slots(container)).toEqual(["a", "b", "sponsor", "d", "e"]);
    expect(centered(container)?.getAttribute("href")).toBe("https://example.com/sponsor");
  });

  it("returns the paid card to the middle when the pointer leaves the fan", () => {
    const { container } = render(<Fan items={items} />);
    const stage = tiles(container)[0]!.parentElement!;

    act(() => pointer("pointerover", tiles(container)[0]!, "mouse"));
    wait(HOVER_DWELL);
    expect(centered(container)?.getAttribute("href")).toBe("https://example.com/a");

    act(() => pointer("pointerout", stage, "mouse"));
    expect(centered(container)?.getAttribute("href")).toBe("https://example.com/sponsor");
    expect(slots(container)).toEqual(["a", "b", "sponsor", "d", "e"]);
  });

  it("opens the card a click lands on, from any slot", () => {
    const { container } = render(<Fan items={items} />);
    // jsdom would try to navigate; the link's own href is what is being checked here.
    container.addEventListener("click", (event) => event.preventDefault());

    const edge = tiles(container)[0] as HTMLAnchorElement;
    expect(edge.getAttribute("target")).toBe("_blank");
    expect(edge.getAttribute("href")).toBe("https://example.com/a");

    act(() => edge.click());
    // A click is a click: it does not rearrange the fan on its way out.
    expect(slots(container)).toEqual(["a", "b", "sponsor", "d", "e"]);
    expect(centered(container)?.getAttribute("href")).toBe("https://example.com/sponsor");
  });

  it("draws an empty tile in the middle as well", () => {
    const { container } = render(<Fan items={[items[0], items[1], undefined, items[3], items[4]]} />);

    act(() => pointer("pointerover", tiles(container)[0]!, "mouse"));
    wait(HOVER_DWELL);

    expect(slots(container)).toEqual(["empty", "b", "a", "d", "e"]);
    expect(tiles(container)[2]?.hasAttribute("data-center")).toBe(true);
  });
});
