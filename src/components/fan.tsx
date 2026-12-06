import { useEffect, useRef, useState } from "react";
import type { CSSProperties, KeyboardEvent, PointerEvent as ReactPointerEvent } from "react";

import { AdLabel } from "@/components/ad-label";
import { Img } from "@/components/media";
import { track } from "@/lib/analytics";
import { CENTER_TILE, FAN_TILES, type HeroItem } from "@/lib/hero";

type FanTile = (typeof FAN_TILES)[number];

/** Stand-ins for tiles the archive has nothing to put in yet. */
const PLACEHOLDER = [
  "linear-gradient(135deg, oklch(0.45 0.2 260), oklch(0.3 0.15 265))",
  "linear-gradient(135deg, oklch(0.3 0 0), oklch(0.15 0 0))",
  "radial-gradient(circle at 50% 50%, oklch(0.75 0 0), oklch(0.18 0 0) 45%)",
  "linear-gradient(135deg, oklch(0.42 0.05 70), oklch(0.3 0.04 60))",
  "linear-gradient(135deg, oklch(0.25 0 0), oklch(0.5 0.08 230))",
];

/** The design's own stage, from which every offset in FAN_TILES is measured. */
const STAGE_W = 612;
const STAGE_H = 146;

/**
 * The tile the fan is built around. Every other tile is laid out at this size and scaled down, so
 * a rearrangement animates one property — transform — instead of a box the browser has to lay out
 * again: five tiles moving at 60fps without touching layout.
 */
const FOCUS = FAN_TILES[CENTER_TILE];

/** How long the pointer has to rest on a tile before the fan rearranges: long enough that crossing
 *  the row does not shuffle it, short enough to read as an answer to the hover. */
export const HOVER_DWELL = 140;

/** Where a slot sits, as a transform on the focus box: move, tilt, scale. All percentages are of
 *  the tile's own box, which is why the geometry in FAN_TILES stays the one source of the shape. */
function slotTransform(s: FanTile): { transform: string; scale: number } {
  const scale = s.w / FOCUS.w;
  const dx = -50 + (s.x / FOCUS.w) * 100;
  const dy = ((s.y + s.h / 2 - FOCUS.h / 2) / FOCUS.h) * 100;
  return { transform: `translate(${dx}%, ${dy}%) rotate(${s.r}deg) scale(${scale})`, scale };
}

/**
 * The fan of pictures at the top. buildHero hands over one entry per tile, left to right, already
 * chosen — a random draw of posts, the curator's featured picks, and any sponsor pinned into the
 * middle — and a hole in that list is drawn as a placeholder.
 *
 * Hovering a tile at the edge moves the fan, not the page: that tile travels into the middle and
 * the one that was there takes its place, so a reader can look at a picture that was drawn too
 * small without leaving the site. An empty tile does the same — the fan moves as a whole, and a
 * tile that refused to would read as broken next to four that do. When the pointer, or the focus,
 * leaves the fan the arrangement returns to the one the page chose, which keeps the paid card in
 * the middle.
 *
 * The keyboard has the same move without a mouse: a tile that takes focus comes forward, and the
 * arrow keys walk the row, so a small card can be read large and Enter then opens it.
 */
export function Fan({ items = [] }: { items: (HeroItem | undefined)[] }) {
  // The tile the reader brought forward, by its place in `items`: a tile with nothing in it has no
  // key of its own, and hovering one should rearrange the fan like any other.
  const [brought, setBrought] = useState<number | null>(null);
  const broughtAt = brought ?? -1;
  const dwell = useRef<number | null>(null);
  /** A swap lands a different tile under the pointer, and that tile's own hover would swap straight
   *  back — the fan buzzes between two cards while the pointer has not moved at all. Hover stays
   *  deaf to it until the pointer actually moves. */
  const pointerMustMove = useRef(false);

  const stopDwell = () => {
    if (dwell.current !== null) {
      window.clearTimeout(dwell.current);
      dwell.current = null;
    }
  };
  useEffect(() => stopDwell, []);

  /** Which entry is drawn in this slot: the brought card in the middle, the middle one in the slot
   *  it just left, everything else where it was. */
  const entryAt = (slot: number) => {
    if (broughtAt < 0) return slot;
    if (slot === CENTER_TILE) return broughtAt;
    if (slot === broughtAt) return CENTER_TILE;
    return slot;
  };

  /** A hover on a tile that is not in the middle, once the pointer has rested on it. */
  const bringForward = (index: number, slot: number) => {
    if (slot === CENTER_TILE || pointerMustMove.current) return;
    stopDwell();
    dwell.current = window.setTimeout(() => {
      dwell.current = null;
      pointerMustMove.current = true;
      setBrought(index);
    }, HOVER_DWELL);
  };

  /** Focus is the keyboard's hover: the tile under the caret comes forward, and Enter opens it. */
  const focusForward = (index: number) => {
    stopDwell();
    setBrought(index);
  };

  /** Arrow keys walk the row of tiles, which is also how the caret moves through the fan. */
  const walkOnArrow = (event: KeyboardEvent<HTMLAnchorElement>) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    const row = [...(event.currentTarget.parentElement?.querySelectorAll<HTMLElement>("a.fan-tile") ?? [])];
    const next = row[row.indexOf(event.currentTarget) + (event.key === "ArrowRight" ? 1 : -1)];
    if (!next) return;
    event.preventDefault();
    next.focus();
  };

  /** The pointer left the fan: back to the arrangement the page chose, which keeps the paid card
   *  in the middle instead of leaving it wherever an accidental hover pushed it. */
  const restOnLeave = (event: ReactPointerEvent) => {
    pointerMustMove.current = false;
    if (event.pointerType !== "mouse") return;
    stopDwell();
    setBrought(null);
  };

  return (
    // The clip sits a little outside the stage: the tilted tiles must not widen the page, but
    // their corners have to fit, and a tile that lifts on hover has to leave the box at the top.
    <div className="relative mx-auto w-full max-w-[628px] overflow-x-clip">
      <div
        className="relative mx-auto aspect-[612/146] w-[calc(100%-16px)] max-w-[612px] [perspective:800px]"
        onPointerMove={() => {
          pointerMustMove.current = false;
        }}
        onPointerLeave={restOnLeave}
        onBlur={(event) => {
          // Focus leaving the fan is the keyboard's pointerleave.
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
            stopDwell();
            setBrought(null);
          }
        }}
      >
        {FAN_TILES.map((s, slot) => {
          const index = entryAt(slot);
          const item = items[index];
          const centered = slot === CENTER_TILE;
          const { transform, scale } = slotTransform(s);
          // The stacking order travels as a variable, not as an inline z-index: an inline value
          // would outrank the hover rule that lifts a tile over its neighbours.
          const style = {
            left: "50%",
            top: 0,
            width: `${(FOCUS.w / STAGE_W) * 100}%`,
            "--fan-z": s.z,
            transform,
          } as CSSProperties;
          const cls =
            "fan-tile absolute aspect-[16/9] overflow-hidden rounded-[6px] border-[3px] border-card bg-card shadow-[var(--shadow-card)] sm:border-[5px]";
          const lift = " hover:-translate-y-3 focus-visible:-translate-y-3";
          const onEnter = (event: ReactPointerEvent) => {
            if (event.pointerType === "mouse") bringForward(index, slot);
          };
          return item ? (
            <a
              key={item.key}
              href={item.href}
              target="_blank"
              rel="noreferrer"
              aria-label={item.kind === "sponsor" ? `${item.label} — Ad` : item.label}
              onClick={
                item.kind === "sponsor" ? () => track("sponsor_click", { name: item.label, slot: "hero" }) : undefined
              }
              // Only a mouse hovers: a tap on a card is a click, and the click is the opening.
              onPointerEnter={onEnter}
              onPointerLeave={stopDwell}
              onFocus={() => focusForward(index)}
              onKeyDown={walkOnArrow}
              className={cls + lift}
              style={style}
              {...(centered ? { "data-center": "" } : {})}
            >
              {/* A card fills the tile; a mark sits on the site's ground with room around it, so a
                  sponsor without a card reads as deliberate rather than as a cropped square. */}
              <Img
                src={item.image}
                alt=""
                className={
                  item.mark
                    ? "h-full w-full bg-[#1b1b1b] object-contain p-4 sm:p-8"
                    : "h-full w-full object-cover"
                }
                fetchPriority="high"
              />
              {item.kind === "sponsor" ? (
                // The label keeps its size while the tile scales: it is the disclosure, and it has
                // to stay as legible on a card drawn at 57% as on the one in the middle.
                <AdLabel
                  onImage
                  corner="right"
                  style={{ transform: `scale(${1 / scale})`, transformOrigin: "top right" }}
                />
              ) : null}
            </a>
          ) : (
            // An empty tile has nothing to open, but it still answers the pointer: the fan is one
            // arrangement, and one tile that ignored the hover would look broken.
            <div
              key={`empty-${index}`}
              className={cls + lift}
              style={style}
              onPointerEnter={onEnter}
              onPointerLeave={stopDwell}
              {...(centered ? { "data-center": "" } : {})}
            >
              <div className="h-full w-full" style={{ background: PLACEHOLDER[index % PLACEHOLDER.length] }} />
            </div>
          );
        })}
      </div>
    </div>
  );
}
