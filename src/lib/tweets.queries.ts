import { queryOptions } from "@tanstack/react-query";
import { getTweets } from "./tweets.functions";

export const tweetsQuery = queryOptions({ queryKey: ["tweets"], queryFn: () => getTweets(), staleTime: 5 * 60_000 });
