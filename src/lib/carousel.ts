/**
 * The two pure pieces of the carousel, kept out of the component file: a module that exports a
 * component and anything else breaks React Fast Refresh, because a hot update would have to replace
 * the constants too.
 */

/** One picture's turn, in milliseconds. */
export const CAROUSEL_MS = 5200;

/** Where the carousel may point: always one of the pictures this post actually has. */
export function activeIndex(index: number, count: number): number {
  if (count <= 0) return 0;
  return Math.min(Math.max(index, 0), count - 1);
}
