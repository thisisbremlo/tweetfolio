/**
 * The "Trending" mark: the few posts readers opened most today.
 *
 * A fixed threshold of 50 opens per day needed traffic this archive does not have yet, so the
 * mark almost never showed. Ranking the day's counts and taking the top few puts the mark
 * where attention actually clustered; the floor keeps a quiet day from marking a post that one
 * reader happened to open.
 */
export const TRENDING_TOP = 3;
export const TRENDING_MIN_CLICKS = 5;

/** The day's most opened posts, most opened first, at most TRENDING_TOP of them. */
export function topTrending(counts: Iterable<readonly [string, number]>): string[] {
  return [...counts]
    .filter(([, count]) => count >= TRENDING_MIN_CLICKS)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, TRENDING_TOP)
    .map(([id]) => id);
}
