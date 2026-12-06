/** What "a lot of readers opened this today" means, and how a post shows it. */
export const TRENDING_CLICKS = 50;

/**
 * True once a post has been opened often enough today that it deserves a mark. The
 * badge is called "Trending" on purpose: the archive does not claim a post is hot, only
 * that people keep opening it.
 */
export function isTrending(clicks: number | undefined): boolean {
  return (clicks ?? 0) >= TRENDING_CLICKS;
}
