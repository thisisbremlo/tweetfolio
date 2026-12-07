import { useCallback, useEffect, useRef, type RefObject } from "react";

/**
 * The label that trails the pointer over a post card. It follows the pointer instead of sitting
 * in the card, so it stays legible over a picture of any colour, and it only exists for a mouse:
 * a finger has no hover to trail.
 *
 * The pointer is fed in as numbers and written straight to the node's transform in an animation
 * frame — no React state, so a wall of cards costs nothing while the mouse moves. The label
 * eases towards the pointer rather than snapping to it, which is what makes it read as trailing
 * the cursor instead of being glued to it.
 */
export type PostHint = {
  ref: RefObject<HTMLSpanElement | null>;
  show: (pointer: { clientX: number; clientY: number; pointerType: string }) => void;
  hide: () => void;
};

/** Share of the remaining distance closed each frame: near enough to the pointer in ~150ms. */
const EASE = 0.26;
/** Below this the label has arrived; the loop stops instead of chasing a sub-pixel forever. */
const SETTLE = 0.4;

export function usePostHint(): PostHint {
  const ref = useRef<HTMLSpanElement | null>(null);
  const target = useRef({ x: 0, y: 0 });
  const placed = useRef({ x: 0, y: 0 });
  const frame = useRef<number | null>(null);
  const visible = useRef(false);
  /* A reader who asked for less motion gets the label where the pointer is, not a chase. */
  const reduced = useRef(false);

  useEffect(() => {
    reduced.current =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }, []);

  const place = useCallback((x: number, y: number) => {
    const node = ref.current;
    if (!node) return;
    placed.current = { x, y };
    node.style.transform = `translate3d(${x}px, ${y}px, 0)`;
  }, []);

  const step = useCallback(() => {
    frame.current = null;
    if (!visible.current) return;
    const dx = target.current.x - placed.current.x;
    const dy = target.current.y - placed.current.y;
    const share = reduced.current ? 1 : EASE;
    place(placed.current.x + dx * share, placed.current.y + dy * share);
    if (!reduced.current && (Math.abs(dx) > SETTLE || Math.abs(dy) > SETTLE)) {
      frame.current = requestAnimationFrame(step);
    }
  }, [place]);

  const show = useCallback(
    (pointer: { clientX: number; clientY: number; pointerType: string }) => {
      if (pointer.pointerType !== "mouse") return;
      const node = ref.current;
      if (!node) return;
      target.current = { x: pointer.clientX, y: pointer.clientY };
      if (!visible.current) {
        // It steps in at the pointer, never flying over from the last card it was on.
        visible.current = true;
        place(pointer.clientX, pointer.clientY);
        node.dataset["visible"] = "true";
      }
      if (reduced.current) {
        place(target.current.x, target.current.y);
        return;
      }
      if (frame.current === null && typeof requestAnimationFrame === "function") {
        frame.current = requestAnimationFrame(step);
      }
    },
    [place, step],
  );

  const hide = useCallback(() => {
    if (!visible.current) return;
    visible.current = false;
    if (frame.current !== null) {
      cancelAnimationFrame(frame.current);
      frame.current = null;
    }
    if (ref.current) ref.current.dataset["visible"] = "false";
  }, []);

  // Fixed coordinates go stale the moment the page moves under the pointer.
  useEffect(() => {
    if (typeof window === "undefined") return;
    window.addEventListener("scroll", hide, { passive: true, capture: true });
    return () => window.removeEventListener("scroll", hide, true);
  }, [hide]);

  useEffect(
    () => () => {
      if (frame.current !== null) cancelAnimationFrame(frame.current);
    },
    [],
  );

  return { ref, show, hide };
}
