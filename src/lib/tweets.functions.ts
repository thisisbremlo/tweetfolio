import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { clientHandle } from "./client-id.server";
import { recordClick, trendingToday } from "./clicks.server";
import { buildHero } from "./hero";
import { sponsors } from "./sponsors";
import { fetchTweets } from "./tweets.server";

/**
 * Posts plus the hero fan. The archive itself is cached, but the fan is drawn per
 * request, so reloading the page brings a new set of pictures. Today's trending posts are
 * read fresh for the same reason: they change faster than the archive does.
 */
export const getTweets = createServerFn({ method: "GET" }).handler(async () => {
  const archive = await fetchTweets();
  // The fan draws from what the page shows: an empty archive draws placeholder tiles, which is
  // honest about there being nothing to look at yet.
  return {
    ...archive,
    hero: buildHero({ posts: archive.tweets, sponsors }),
    trending: await trendingToday(),
  };
});

const clickSchema = z.object({ id: z.string().regex(/^\d{1,25}$/) });

/**
 * One open of a post, counted for today's mark; never blocks the trip to X.
 *
 * The id has to be one the archive shows, and each client has a daily allowance, so a script
 * cannot put an arbitrary post on the mark.
 */
export const recordPostClick = createServerFn({ method: "POST" })
  .validator((input: unknown) => clickSchema.parse(input))
  .handler(async ({ data }) => {
    const archive = await fetchTweets();
    if (!archive.tweets.some((post) => post.id === data.id)) return { ok: true, counted: false };
    const result = await recordClick(data.id, new Date(), await clientHandle());
    return { ok: true, counted: result === "counted" };
  });
