import { describe, expect, it } from "vitest";

import { placePreview, type PreviewMedia, type Placement } from "@/lib/preview";

const landscape: PreviewMedia = { width: 1200, height: 800 };
const portrait: PreviewMedia = { width: 900, height: 1600 };
const text: PreviewMedia = null;

const viewports = [
  { w: 320, h: 568 },
  { w: 375, h: 667 },
  { w: 390, h: 844 },
  { w: 768, h: 1024 },
  { w: 1280, h: 800 },
  { w: 1440, h: 900 },
];

const CHROME = 44;

function overlaps(p: Placement, x: number, y: number) {
  const height = p.mediaHeight + CHROME;
  return x > p.left && x < p.left + p.width && y > p.top && y < p.top + height;
}

/** Walks the pointer over every viewport and media shape, collecting failures instead of asserting per step. */
function scan(step: number, check: (p: Placement, x: number, y: number, w: number, h: number) => string | null) {
  const failures: string[] = [];
  for (const { w, h } of viewports) {
    for (const media of [landscape, portrait, text]) {
      for (let x = 0; x <= w; x += step) {
        for (let y = 0; y <= h; y += step) {
          const p = placePreview({ x, y, viewportWidth: w, viewportHeight: h, media });
          const problem = check(p, x, y, w, h);
          if (problem) failures.push(`${problem} @ ${w}x${h} pointer ${x},${y} panel ${JSON.stringify(p)}`);
        }
      }
    }
  }
  return failures;
}

describe("placePreview", () => {
  it("sits down-right of the pointer when there is room", () => {
    const p = placePreview({ x: 100, y: 100, viewportWidth: 1440, viewportHeight: 900, media: landscape });
    expect(p.left).toBe(118);
    expect(p.top).toBe(118);
    expect(p.width).toBe(300);
  });

  it("flips to the left of the pointer near the right edge", () => {
    const p = placePreview({ x: 1400, y: 100, viewportWidth: 1440, viewportHeight: 900, media: landscape });
    expect(p.left + p.width).toBeLessThanOrEqual(1400);
  });

  it("never places the panel over the pointer, on any viewport and media shape", () => {
    const failures = scan(8, (p, x, y) => (overlaps(p, x, y) ? "pointer inside panel" : null));
    expect(failures.slice(0, 5)).toEqual([]);
  });

  it("keeps the whole panel inside the viewport", () => {
    const failures = scan(8, (p, _x, _y, w, h) => {
      const height = p.mediaHeight + CHROME;
      if (p.left < 0 || p.top < 0) return "negative origin";
      if (p.left + p.width > w) return "overflows right";
      if (p.top + height > h) return "overflows bottom";
      return null;
    });
    expect(failures.slice(0, 5)).toEqual([]);
  });

  it("shrinks tall media instead of covering the pointer on a short viewport", () => {
    const p = placePreview({ x: 180, y: 250, viewportWidth: 320, viewportHeight: 568, media: portrait });
    expect(overlaps(p, 180, 250)).toBe(false);
    expect(p.mediaHeight).toBeLessThan(280);
  });
});
