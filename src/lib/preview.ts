/**
 * Geometry for the list view's pointer preview. Kept as a pure function so the one
 * rule that matters — the pointer is never inside the panel, and the panel never
 * leaves the viewport — can be tested instead of only eyeballed.
 */
export type PreviewMedia = { width: number; height: number };

export type Placement = {
  left: number;
  top: number;
  width: number;
  mediaHeight: number;
  /** False when the viewport is too small to place a panel without covering the pointer. */
  visible: boolean;
};

/** The panel box itself. */
export const PREVIEW_WIDTH = 300;
/** Caption row plus the panel's p-2 padding, measured in the browser at 43–44px. */
export const PREVIEW_CHROME = 44;

const GAP = 18;
const PAD = 8;
const IMAGE_INSET = 16;
const MAX_MEDIA = 280;
const MIN_MEDIA = 64;
const MIN_WIDTH = 120;

export function placePreview(input: {
  x: number;
  y: number;
  viewportWidth: number;
  viewportHeight: number;
  media: PreviewMedia;
}): Placement {
  const { x, y, viewportWidth: vw, viewportHeight: vh, media } = input;
  const hidden: Placement = { left: 0, top: 0, width: 0, mediaHeight: 0, visible: false };

  // Sideways first: the pointer is a fixed distance from the panel's nearest edge, on
  // whichever side has room. No room at all means no panel rather than an overflow.
  const spaceRight = vw - PAD - (x + GAP);
  const spaceLeft = x - GAP - PAD;
  const toRight = spaceRight >= spaceLeft;
  const availableWidth = Math.max(spaceRight, spaceLeft);
  if (availableWidth < MIN_WIDTH) return hidden;

  const width = Math.min(PREVIEW_WIDTH, availableWidth);
  const left = toRight ? x + GAP : Math.max(PAD, x - GAP - width);

  // Then vertically: natural media height, capped, and shrunk to the taller gap so a
  // portrait clip on a phone still leaves the pointer uncovered.
  const natural = media.width > 0 ? Math.round((width - IMAGE_INSET) * (media.height / media.width)) : MIN_MEDIA;
  let mediaHeight = Math.min(MAX_MEDIA, Math.max(MIN_MEDIA, natural));
  const spaceBelow = vh - PAD - (y + GAP);
  const spaceAbove = y - GAP - PAD;
  const room = Math.max(spaceBelow, spaceAbove);
  if (room < PREVIEW_CHROME + MIN_MEDIA) return hidden;
  if (mediaHeight + PREVIEW_CHROME > room) {
    mediaHeight = Math.max(MIN_MEDIA, Math.min(mediaHeight, room - PREVIEW_CHROME));
  }
  const height = mediaHeight + PREVIEW_CHROME;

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
    visible: true,
  };
}
