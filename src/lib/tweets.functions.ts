import { createServerFn } from "@tanstack/react-start";
import { buildHero } from "./hero";
import { sponsors } from "./sponsors";
import { sampleTweet } from "./sample";
import { fetchTweets } from "./tweets.server";

/**
 * Posts plus the hero fan. The archive itself is cached, but the fan is drawn per
 * request, so reloading the page brings a new set of pictures.
 */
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
  return { ...archive, hero: buildHero({ posts, sponsors }) };
});
