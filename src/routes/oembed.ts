import { createFileRoute } from "@tanstack/react-router";

import { OEMBED_PATH, oembedJson } from "@/lib/embed";
import { statusId } from "@/lib/tweet-link";
import { fetchTweets } from "@/lib/tweets.server";

/**
 * The machine's way to the embed: a site that is given a link asks here what to draw, and gets
 * the iframe, its size, the provider and the author. Both a card address and the original X link
 * are accepted, because a paste can be either.
 */
function embedId(raw: string | null): string | null {
  if (!raw) return null;
  const card = raw.match(/\/embed\/(\d{1,25})/);
  if (card?.[1]) return card[1];
  return statusId(raw);
}

const json = (body: unknown, status = 200) =>
  Response.json(body, {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "access-control-allow-origin": "*",
      "cache-control": status === 200 ? "public, max-age=3600" : "no-store",
    },
  });

export const Route = createFileRoute("/oembed")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const params = new URL(request.url).searchParams;
        const id = embedId(params.get("url")) ?? embedId(params.get("id"));
        if (!id) {
          return json(
            { error: `Send ?url= or ?id=. This endpoint answers at ${OEMBED_PATH}.` },
            400,
          );
        }
        const archive = await fetchTweets();
        const post = archive.tweets.find((tweet) => tweet.id === id);
        if (!post) return json({ error: "That post is not in the archive." }, 404);
        return new Response(oembedJson(new URL(request.url).origin, post), {
          headers: {
            "content-type": "application/json; charset=utf-8",
            "access-control-allow-origin": "*",
            "cache-control": "public, max-age=3600",
          },
        });
      },
    },
  },
});
