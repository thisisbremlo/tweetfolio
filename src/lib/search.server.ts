import { answerSearch } from "./site-search";
import { fetchTweets } from "./tweets.server";

/**
 * The search endpoint with the archive behind it. Kept apart from `site-search` so the text, the
 * ranking and the answer stay importable without Notion, KV or anything else only the server has.
 *
 * The archive is the cached copy the wall reads, so a search costs no Notion walk and no per-post
 * request: the site already has its posts in hand.
 */
export function answerSiteSearch(request: Request): Promise<Response> {
  return answerSearch(request, async () => (await fetchTweets()).tweets);
}
