import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PostCursorHint } from "@/components/post-cursor";
import { usePostHint } from "@/hooks/use-post-hint";

function Harness() {
  const hint = usePostHint();
  return (
    <>
      <a
        href="https://x.com/a/status/1"
        onPointerEnter={(event) => hint.show(event)}
        onPointerMove={(event) => hint.show(event)}
        onPointerLeave={hint.hide}
      >
        post
      </a>
      <PostCursorHint hint={hint} />
    </>
  );
}

const follower = (root: HTMLElement) => root.querySelector<HTMLElement>("[data-visible]")!;
const post = (root: HTMLElement) => root.querySelector("a")!;
const visible = (root: HTMLElement) => follower(root).getAttribute("data-visible") === "true";

/** React answers onPointerEnter and onPointerLeave from the browser's pointerover/pointerout pair. */
function pointer(
  type: "pointerover" | "pointerout",
  target: Element,
  pointerType: "mouse" | "touch",
  x = 0,
  y = 0,
) {
  const event = new Event(type, { bubbles: true, cancelable: true });
  Object.defineProperty(event, "pointerType", { value: pointerType });
  Object.defineProperty(event, "clientX", { value: x });
  Object.defineProperty(event, "clientY", { value: y });
  Object.defineProperty(event, "relatedTarget", { value: document.body });
  act(() => {
    target.dispatchEvent(event);
  });
}

afterEach(cleanup);

describe("PostCursorHint", () => {
  it("stays away until a mouse enters the post, and leaves with it", () => {
    const { container } = render(<Harness />);
    expect(visible(container)).toBe(false);

    pointer("pointerover", post(container), "mouse", 40, 60);
    expect(visible(container)).toBe(true);

    pointer("pointerout", post(container), "mouse");
    expect(visible(container)).toBe(false);
  });

  it("does not appear for a finger, which has no hover", () => {
    const { container } = render(<Harness />);
    pointer("pointerover", post(container), "touch", 40, 60);
    expect(visible(container)).toBe(false);
  });

  it("steps in at the pointer instead of travelling from the last card", () => {
    const { container } = render(<Harness />);
    pointer("pointerover", post(container), "mouse", 10, 20);
    pointer("pointerout", post(container), "mouse");

    pointer("pointerover", post(container), "mouse", 300, 400);
    expect(follower(container).style.transform).toBe("translate3d(300px, 400px, 0)");
  });

  it("draws the label in the site's button clothes, with its own pop and wiggle layers", () => {
    const { container } = render(<Harness />);
    expect(container.textContent).toContain("Open X post");
    const chip = follower(container).querySelector(".post-hint-chip");
    expect(chip?.className).toContain("bg-foreground");
    expect(chip?.className).toContain("ring-1");
    expect(follower(container).querySelector(".post-hint")).not.toBeNull();
  });

  it("wiggles while the pointer moves and comes to rest once it stops", () => {
    vi.useFakeTimers();
    try {
      const { container } = render(<Harness />);
      const chip = follower(container).querySelector<HTMLElement>(".post-hint-chip")!;

      pointer("pointerover", post(container), "mouse", 40, 60);
      act(() => {
        vi.advanceTimersByTime(48);
      });
      expect(chip.style.transform).toContain("rotate(");

      act(() => {
        vi.advanceTimersByTime(2000);
      });
      expect(chip.style.transform).toBe("");
    } finally {
      vi.useRealTimers();
    }
  });

  it("does not take the pointer's clicks", () => {
    const { container } = render(<Harness />);
    expect(follower(container).className).toContain("pointer-events-none");
  });
});
