import { describe, expect, it } from "vitest";

import { placePreview, type Placement, type PreviewMedia } from "@/lib/preview";

const landscape: PreviewMedia = { width: 1200, height: 800 };
const portrait: PreviewMedia = { width: 900, height: 1600 };
const extreme: PreviewMedia = { width: 400, height: 2400 };

const viewports = [
  { w: 320, h: 568 },
  { w: 375, h: 667 },
  { w: 390, h: 844 },
  { w: 768, h: 1024 },
  { w: 1280, h: 800 },
  { w: 1440, h: 900 },
];

const mediaShapes = [landscape, portrait, extreme];

function overlaps(p: Placement, x: number, y: number) {
  return x > p.left && x < p.left + p.width && y > p.top && y < p.top + p.height;
}

/** Walks the pointer over every viewport and media shape, collecting failures instead of asserting per step. */
function scan(
  step: number,
  check: (p: Placement, x: number, y: number, w: number, h: number) => string | null,
) {
  const failures: string[] = [];
  let placed = 0;
  for (const { w, h } of viewports) {
    for (const media of mediaShapes) {
      for (let x = 0; x <= w; x += step) {
        for (let y = 0; y <= h; y += step) {
          const p = placePreview({ x, y, viewportWidth: w, viewportHeight: h, media });
          if (!p.visible) continue;
          placed += 1;
          const problem = check(p, x, y, w, h);
          if (problem)
            failures.push(`${problem} @ ${w}x${h} pointer ${x},${y} panel ${JSON.stringify(p)}`);
        }
      }
    }
  }
  return { failures, placed };
}

describe("placePreview", () => {
  it("sits down-right of the pointer when there is room", () => {
    const p = placePreview({
      x: 100,
      y: 100,
      viewportWidth: 1440,
      viewportHeight: 900,
      media: landscape,
    });
    expect(p.left).toBe(118);
    expect(p.top).toBe(118);
    expect(p.width).toBe(300);
    // The panel is the picture alone: 300 wide at 3:2.
    expect(p.height).toBe(200);
    expect(p.visible).toBe(true);
  });

  it("flips to the left of the pointer near the right edge", () => {
    const p = placePreview({
      x: 1400,
      y: 100,
      viewportWidth: 1440,
      viewportHeight: 900,
      media: landscape,
    });
    expect(p.visible).toBe(true);
    expect(p.left + p.width).toBeLessThanOrEqual(1400);
  });

  it("never places the panel over the pointer, on any viewport and media shape", () => {
    const { failures, placed } = scan(8, (p, x, y) =>
      overlaps(p, x, y) ? "pointer inside panel" : null,
    );
    expect(placed).toBeGreaterThan(1000);
    expect(failures.slice(0, 5)).toEqual([]);
  });

  it("keeps the whole panel inside the viewport", () => {
    const { failures } = scan(8, (p, _x, _y, w, h) => {
      if (p.left < 0 || p.top < 0) return "negative origin";
      if (p.left + p.width > w) return "overflows right";
      if (p.top + p.height > h) return "overflows bottom";
      return null;
    });
    expect(failures.slice(0, 5)).toEqual([]);
  });

  it("declines to show anything when the viewport cannot hold a panel", () => {
    for (const { w, h } of [
      { w: 200, h: 300 },
      { w: 260, h: 400 },
      { w: 280, h: 900 },
    ]) {
      const p = placePreview({
        x: Math.round(w / 2),
        y: Math.round(h / 2),
        viewportWidth: w,
        viewportHeight: h,
        media: portrait,
      });
      expect(p.visible).toBe(false);
      expect(p.width).toBe(0);
    }
  });

  it("shrinks tall media instead of covering the pointer on a short viewport", () => {
    const p = placePreview({
      x: 180,
      y: 250,
      viewportWidth: 375,
      viewportHeight: 667,
      media: portrait,
    });
    expect(p.visible).toBe(true);
    expect(overlaps(p, 180, 250)).toBe(false);
    expect(p.height).toBeLessThanOrEqual(280);
    // The aspect ratio is kept, so a portrait stays a portrait rather than being cropped.
    expect(p.width / p.height).toBeCloseTo(portrait.width / portrait.height, 1);
  });
});
