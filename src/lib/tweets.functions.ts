import { createServerFn } from "@tanstack/react-start";
import { buildHero } from "./hero";
import { sponsors } from "./sponsors";
import { fetchTweets } from "./tweets.server";

/**
 * Posts plus the hero fan. The archive itself is cached, but the fan is drawn per
 * request, so reloading the page brings a new set of pictures.
 */
export const getTweets = createServerFn({ method: "GET" }).handler(async () => {
  const archive = await fetchTweets();
  return { ...archive, hero: buildHero({ posts: archive.tweets, sponsors }) };
});
