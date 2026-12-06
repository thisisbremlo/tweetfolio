/**
 * Geometry for the list view's pointer preview. Kept as a pure function so the
 * one rule that matters — the pointer is never inside the panel — can be tested
 * across viewports and media shapes instead of only eyeballed.
 */
export type PreviewMedia = { width: number; height: number } | null;

export type Placement = { left: number; top: number; width: number; mediaHeight: number };

/** Panel width, pointer gap, viewport padding, and the caption/padding around the media. */
const WIDTH = 300;
const GAP = 18;
const PAD = 8;
const CHROME = 44;
const MAX_MEDIA = 280;
const MIN_MEDIA = 64;
const TEXT_MEDIA = 96;
const MIN_WIDTH = 120;

export function placePreview(input: {
  x: number;
  y: number;
  viewportWidth: number;
  viewportHeight: number;
  media: PreviewMedia;
}): Placement {
  const { x, y, viewportWidth: vw, viewportHeight: vh, media } = input;

  // Sideways first: sit beside the pointer, on whichever side has room, shrinking
  // the panel rather than covering the pointer when neither side has a full 300px.
  const spaceRight = vw - PAD - (x + GAP);
  const spaceLeft = x - GAP - PAD;
  const toRight = spaceRight >= spaceLeft;
  const availableWidth = Math.max(spaceRight, spaceLeft);
  const width = Math.min(WIDTH, Math.max(MIN_WIDTH, availableWidth));
  const left = toRight ? x + GAP : Math.max(PAD, x - GAP - width);

  // Then vertically: natural media height, capped, and shrunk to the taller gap so
  // a portrait clip on a phone still leaves the pointer uncovered.
  const natural = media && media.width > 0 ? Math.round(width * (media.height / media.width)) : TEXT_MEDIA;
  let mediaHeight = Math.min(MAX_MEDIA, natural);
  const spaceBelow = vh - PAD - (y + GAP);
  const spaceAbove = y - GAP - PAD;
  const room = Math.max(spaceBelow, spaceAbove);
  if (mediaHeight + CHROME > room) {
    mediaHeight = Math.max(MIN_MEDIA, Math.min(mediaHeight, room - CHROME));
  }
  const height = mediaHeight + CHROME;

  const top = height <= spaceBelow
    ? y + GAP
    : height <= spaceAbove
      ? y - GAP - height
      : spaceBelow >= spaceAbove
        ? Math.min(y + GAP, Math.max(PAD, vh - PAD - height))
        : Math.max(PAD, y - GAP - height);

  return {
    left,
    top: Math.max(PAD, Math.min(top, vh - PAD - height)),
    width,
    mediaHeight,
  };
}
