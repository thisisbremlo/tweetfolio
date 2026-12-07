/**
 * Geometry for the list view's pointer preview. Kept as a pure function so the one
 * rule that matters — the pointer is never inside the panel, and the panel never
 * leaves the viewport — can be tested instead of only eyeballed.
 *
 * The panel is the picture itself: no card, no padding, no caption underneath, so the
 * only thing that decides its size is the media's own aspect ratio. The width is capped
 * by the room to the side of the pointer and by the room above or below it, which keeps
 * a tall picture from running off the viewport without cropping it.
 */
export type PreviewMedia = { width: number; height: number };

export type Placement = {
  left: number;
  top: number;
  width: number;
  height: number;
  /** False when the viewport is too small to place a panel without covering the pointer. */
  visible: boolean;
};

/** The widest the picture ever gets. */
const PREVIEW_WIDTH = 300;
/** The tallest it ever gets; a page of portraits should not turn into full-screen images. */
const MAX_HEIGHT = 280;
const GAP = 18;
const PAD = 8;
const MIN_WIDTH = 120;
/** X photos are mostly 4:3; a source that does not say still has to draw something. */
const FALLBACK_RATIO = 4 / 3;

export function placePreview(input: {
  x: number;
  y: number;
  viewportWidth: number;
  viewportHeight: number;
  media: PreviewMedia;
}): Placement {
  const { x, y, viewportWidth: vw, viewportHeight: vh, media } = input;
  const hidden: Placement = { left: 0, top: 0, width: 0, height: 0, visible: false };

  // Sideways first: the pointer is a fixed distance from the panel's nearest edge, on
  // whichever side has room. No room at all means no panel rather than an overflow.
  const spaceRight = vw - PAD - (x + GAP);
  const spaceLeft = x - GAP - PAD;
  const toRight = spaceRight >= spaceLeft;
  const availableWidth = Math.max(spaceRight, spaceLeft);
  if (availableWidth < MIN_WIDTH) return hidden;

  // Then vertically: the taller side caps the picture's height, and with it the width the
  // aspect ratio allows. A picture that would come out narrower than a readable thumbnail
  // on both axes is not shown at all.
  const spaceBelow = vh - PAD - (y + GAP);
  const spaceAbove = y - GAP - PAD;
  const room = Math.max(spaceBelow, spaceAbove);
  const ratio = media.width > 0 && media.height > 0 ? media.width / media.height : FALLBACK_RATIO;
  const maxHeight = Math.min(MAX_HEIGHT, room);
  const width = Math.min(PREVIEW_WIDTH, availableWidth, maxHeight * ratio);
  if (width < MIN_WIDTH) return hidden;
  const height = Math.round(width / ratio);

  const left = toRight ? x + GAP : x - GAP - width;
  // The height was capped by the taller side, so one comparison decides it: below the
  // pointer, or above it.
  const top = height <= spaceBelow ? y + GAP : y - GAP - height;

  return { left, top, width, height, visible: true };
}
