import { act, cleanup, render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { Fan } from "@/components/fan";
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
const items: (HeroItem | undefined)[] = [
  card("a"),
  card("b"),
  card("sponsor", "sponsor"),
  card("d"),
  card("e"),
];

const tiles = (root: HTMLElement) => [...root.querySelectorAll<HTMLElement>(".fan-tile")];
/** What each slot shows, left to right: the href of the card, or "empty" for a placeholder. */
const slots = (root: HTMLElement) =>
  tiles(root).map(
    (tile) => tile.getAttribute("href")?.replace("https://example.com/", "") ?? "empty",
  );
const centered = (root: HTMLElement) =>
  tiles(root).find((tile) => tile.hasAttribute("data-center"));

/** React answers onPointerEnter and onPointerLeave from the browser's pointerover/pointerout pair. */
function pointer(
  type: "pointerover" | "pointerout" | "pointermove",
  target: Element,
  pointerType: "mouse" | "touch",
) {
  const event = new Event(type, { bubbles: true, cancelable: true });
  Object.defineProperty(event, "pointerType", { value: pointerType });
  Object.defineProperty(event, "relatedTarget", { value: document.body });
  target.dispatchEvent(event);
}

describe("Fan", () => {
  it("draws the five entries in the order it was given, with the middle marked", () => {
    const { container } = render(<Fan items={items} />);
    expect(slots(container)).toEqual(["a", "b", "sponsor", "d", "e"]);
    expect(centered(container)?.getAttribute("href")).toBe("https://example.com/sponsor");
  });

  it("lifts the tile the pointer is on, and moves nothing", () => {
    const { container } = render(<Fan items={items} />);

    act(() => pointer("pointerover", tiles(container)[0]!, "mouse"));

    // The lift is the only answer: the arrangement is the page's, and it holds still.
    expect(tiles(container)[0]?.className).toContain("hover:-translate-y-3");
    expect(slots(container)).toEqual(["a", "b", "sponsor", "d", "e"]);
    expect(centered(container)?.getAttribute("href")).toBe("https://example.com/sponsor");
  });

  it("does not rearrange when the pointer leaves either", () => {
    const { container } = render(<Fan items={items} />);
    const stage = tiles(container)[0]!.parentElement!;

    act(() => pointer("pointerover", tiles(container)[0]!, "mouse"));
    act(() => pointer("pointerout", stage, "mouse"));

    expect(slots(container)).toEqual(["a", "b", "sponsor", "d", "e"]);
  });

  it("walks the row with the arrow keys", () => {
    const { container } = render(<Fan items={items} />);
    const edge = tiles(container)[0] as HTMLAnchorElement;
    act(() => edge.focus());

    act(() => {
      edge.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    });

    // The next tile in the row, in the order the fan is drawn in: nothing has moved it.
    expect(document.activeElement?.getAttribute("href")).toBe("https://example.com/b");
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
    expect(slots(container)).toEqual(["a", "b", "sponsor", "d", "e"]);
  });

  it("draws a placeholder tile for a hole in the list", () => {
    const { container } = render(
      <Fan items={[items[0], items[1], undefined, items[3], items[4]]} />,
    );
    expect(tiles(container)).toHaveLength(5);
    expect(slots(container)).toEqual(["a", "b", "empty", "d", "e"]);
    expect(tiles(container)[2]?.hasAttribute("data-center")).toBe(true);
  });
});
