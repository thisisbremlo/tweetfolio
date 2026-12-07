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
 *
 * The wiggle lives here too, on the chip: it is only fed while the pointer is actually moving,
 * so the label bobs about under a hand on the move and then comes to rest once the pointer
 * stands still. A CSS animation could not do that without freezing mid-tilt, since pausing it
 * leaves whatever frame it was on.
 */
export type PostHint = {
  ref: RefObject<HTMLSpanElement | null>;
  chipRef: RefObject<HTMLSpanElement | null>;
  show: (pointer: { clientX: number; clientY: number; pointerType: string }) => void;
  hide: () => void;
};

/** Share of the remaining distance closed each frame: near enough to the pointer in ~150ms. */
const EASE = 0.26;
/** Below this the label has arrived; the loop stops instead of chasing a sub-pixel forever. */
const SETTLE = 0.4;
/** A pointer that has not moved for this long is standing still; the wiggle winds down. */
const IDLE = 260;
/** Share of the remaining wiggle given up per frame once the pointer stops: quiet in ~300ms. */
const CALM = 0.12;
/** How far the chip wanders from the pointer, and how far it tips, at full wiggle. */
const WANDER_X = 2.4;
const WANDER_Y = 2.2;
const TIP = 2.6;
const TAU = Math.PI * 2;
/** Two sines whose periods do not divide each other, so the loop has no visible seam. */
const SPEED_X = 0.9;
const SPEED_Y = 0.7;
const SPEED_TIP = 0.55;

export function usePostHint(): PostHint {
  const ref = useRef<HTMLSpanElement | null>(null);
  const chipRef = useRef<HTMLSpanElement | null>(null);
  const target = useRef({ x: 0, y: 0 });
  const placed = useRef({ x: 0, y: 0 });
  const frame = useRef<number | null>(null);
  const visible = useRef(false);
  /* When the pointer last moved; the wiggle is fed for IDLE after it. */
  const moved = useRef(0);
  /* Current wiggle strength, eased between full and none so it never stops mid-tilt. */
  const wobble = useRef(0);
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

  /** Puts the wiggle on the chip, or wipes it so the chip rests square. */
  const wobbleTo = useCallback((strength: number, now: number) => {
    const node = chipRef.current;
    wobble.current = strength;
    if (!node) return;
    if (strength <= 0.001) {
      node.style.transform = "";
      return;
    }
    const t = now / 1000;
    const x = Math.sin(t * TAU * SPEED_X) * WANDER_X * strength;
    const y = Math.cos(t * TAU * SPEED_Y) * WANDER_Y * strength;
    const tip = Math.sin(t * TAU * SPEED_TIP) * TIP * strength;
    node.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) rotate(${tip.toFixed(2)}deg)`;
  }, []);

  const step = useCallback(() => {
    frame.current = null;
    if (!visible.current) return;
    const now = typeof performance === "undefined" ? Date.now() : performance.now();
    const dx = target.current.x - placed.current.x;
    const dy = target.current.y - placed.current.y;
    const settled = Math.abs(dx) <= SETTLE && Math.abs(dy) <= SETTLE;
    if (settled) place(target.current.x, target.current.y);
    else {
      const share = reduced.current ? 1 : EASE;
      place(placed.current.x + dx * share, placed.current.y + dy * share);
    }

    const wants = !reduced.current && now - moved.current < IDLE ? 1 : 0;
    let strength = wobble.current + (wants - wobble.current) * CALM;
    if (Math.abs(wants - strength) < 0.01) strength = wants;
    wobbleTo(strength, now);

    const animating = !reduced.current && strength > 0;
    if ((!settled || animating) && typeof requestAnimationFrame === "function") {
      frame.current = requestAnimationFrame(step);
    }
  }, [place, wobbleTo]);

  const show = useCallback(
    (pointer: { clientX: number; clientY: number; pointerType: string }) => {
      if (pointer.pointerType !== "mouse") return;
      const node = ref.current;
      if (!node) return;
      target.current = { x: pointer.clientX, y: pointer.clientY };
      moved.current = typeof performance === "undefined" ? Date.now() : performance.now();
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
    wobbleTo(0, 0);
    if (ref.current) ref.current.dataset["visible"] = "false";
  }, [wobbleTo]);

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

  return { ref, chipRef, show, hide };
}
