import type { Tweet } from "./tweets.server";

/**
 * The archive lives in Notion, so a copy of the site without a database — a fresh clone,
 * a preview before the connector is set up — has nothing to show and looks broken rather
 * than early. One entry stands in for it, labelled as a sample, so the layout a reader is
 * meant to see is visible without pretending to be curated content. It never joins an
 * archive that has posts of its own.
 */
export const sampleTweet: Tweet = {
  id: "0",
  url: "https://x.com",
  text: "Every post in the archive resolves to a picture or a clip, and carries its author and its X link. This one is only here so the page has something to show until the archive does.",
  authorName: "Sample entry",
  authorHandle: "tweetfolio",
  avatar: null,
  date: null,
  tags: ["Sample"],
  category: null,
  featured: false,
  degraded: false,
  media: { type: "photo", src: "/sample/entry.jpg", poster: null, width: 880, height: 1184 },
};
