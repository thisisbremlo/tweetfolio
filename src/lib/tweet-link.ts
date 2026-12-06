/**
 * One spelling of "this is a post" for both sides: the archive reads it out of a Notion column,
 * the admin page reads it out of the box someone pasted into. Two regexes would drift, and the
 * difference would show up as a post the archive cannot find.
 */

/** Any x.com/twitter.com status link, whatever the surrounding text is. */
export const TWEET_URL_RE =
  /https?:\/\/(?:www\.|mobile\.)?(?:twitter|x)\.com\/([A-Za-z0-9_]+)\/status(?:es)?\/(\d+)/;

/**
 * The numeric id of the post a link points at, or null. Accepts a bare id too, because that is
 * what a browser's address bar sometimes ends up copying.
 */
export function statusId(input: string): string | null {
  const match = input.match(TWEET_URL_RE);
  if (match?.[2]) return match[2];
  const bare = input.trim();
  return /^\d{5,25}$/.test(bare) ? bare : null;
}
