import { createFileRoute } from "@tanstack/react-router";

import { embedHtml } from "@/lib/embed";
import { fetchTweets } from "@/lib/tweets.server";

/**
 * One card as a page of its own, for someone else's site. No application script and no page
 * shell: the file is the card, so an embed costs the page one request and nothing else.
 *
 * A card that is not in the archive answers 404 with the same small page, so a stale embed says
 * what happened instead of showing an empty frame.
 */
export const Route = createFileRoute("/embed/$id")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const archive = await fetchTweets();
        const post = archive.tweets.find((tweet) => tweet.id === params.id) ?? null;
        return new Response(embedHtml(new URL(request.url).origin, post), {
          status: post ? 200 : 404,
          headers: {
            "content-type": "text/html; charset=utf-8",
            "cache-control": "public, max-age=3600",
          },
        });
      },
    },
  },
});
