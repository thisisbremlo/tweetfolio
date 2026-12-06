import { createServerFn } from "@tanstack/react-start";
import { fetchTweets } from "./tweets.server";

export const getTweets = createServerFn({ method: "GET" }).handler(async () => fetchTweets());
