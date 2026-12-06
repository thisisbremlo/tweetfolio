import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { clientHandle } from "./client-id.server";
import { recordClick, trendingToday } from "./clicks.server";
import { buildHero } from "./hero";
import { ogImageFor } from "./og.server";
import { sponsors, type Sponsor } from "./sponsors";
import { sampleTweet } from "./sample";
import { fetchTweets } from "./tweets.server";

/**
 * Posts plus the hero fan. The archive itself is cached, but the fan is drawn per
 * request, so reloading the page brings a new set of pictures. Today's trending posts are
 * read fresh for the same reason: they change faster than the archive does.
 */
/**
 * The pinned sponsors with the card the fan draws: their site's own og:image, read on the
 * server (and remembered, so it is one request a week per sponsor), or a screenshot of their
 * first screen when they publish none, or their icon when neither is possible.
 */
async function withCards(list: Sponsor[]): Promise<Sponsor[]> {
  return Promise.all(
    list.map(async (sponsor) => {
      if (!sponsor.hero || sponsor.heroImage) return sponsor;
      const card = await ogImageFor(sponsor.url);
      return card ? { ...sponsor, heroImage: card } : sponsor;
    }),
  );
}

export const getTweets = createServerFn({ method: "GET" }).handler(async () => {
  const archive = await fetchTweets();
  // The fan draws from what the page shows, so an archive with nothing in it gets a tile
  // from the sample entry standing in for it rather than a row of gradient holes. A real
  // error draws no tile: the sample is not a picture of the archive that failed.
  const posts = archive.tweets.length
    ? archive.tweets
    : archive.error
      ? []
      : [sampleTweet];
  return {
    ...archive,
    hero: buildHero({ posts, sponsors: await withCards(sponsors) }),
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
