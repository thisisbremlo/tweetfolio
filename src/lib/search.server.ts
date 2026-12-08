import { archiveStore } from "./archive-cache.server";
import { answerSearch, SEARCH_LIMIT, searchBusy } from "./site-search";
import { fetchTweets } from "./tweets.server";

/**
 * The search endpoint with the archive behind it. Kept apart from `site-search` so the text, the
 * ranking and the answer stay importable without Notion, KV or anything else only the server has.
 *
 * The archive is the cached copy the wall reads, so a search costs no Notion walk and no per-post
 * request: the site already has its posts in hand.
 */

/* The allowance itself is in `site-search`, beside the answer it limits, so the manual can state
 * the same number the server enforces. */
const WINDOW_SECONDS = 60;

/**
 * Whether this address may search now, counted in the namespace the archive already uses.
 *
 * Best effort on purpose: no store, no caller address (a host that names nobody) or an unreadable
 * counter all let the request through. The endpoint is public and read-only, so the limiter is
 * there to keep one client from spending the archive's refresh budget, not to guard a secret.
 */
export async function withinSearchLimit(request: Request): Promise<boolean> {
  const store = archiveStore();
  const address = request.headers.get("cf-connecting-ip");
  if (!store || !address) return true;
  const window = Math.floor(Date.now() / (WINDOW_SECONDS * 1000));
  const key = `search:${window}:${address}`;
  try {
    const used = Number((await store.get(key)) ?? "0");
    if (used >= SEARCH_LIMIT) return false;
    await store.put(key, String(used + 1), { expirationTtl: WINDOW_SECONDS * 2 });
    return true;
  } catch (error) {
    /* A limiter that cannot count is not allowed to become an outage. */
    console.error("search: could not count this request", error);
    return true;
  }
}

export async function answerSiteSearch(request: Request): Promise<Response> {
  if (!(await withinSearchLimit(request))) return searchBusy();
  return answerSearch(request, async () => {
    const archive = await fetchTweets();
    return { posts: archive.tweets, asOf: archive.asOf };
  });
}
