import { queryOptions } from "@tanstack/react-query";
import { getTweets } from "./tweets.functions";

// The hero fan is drawn per request, so a window-focus refetch would re-roll the
// pictures under a reader who never left the page. Reload or navigation refreshes it.
export const tweetsQuery = queryOptions({
  queryKey: ["tweets"],
  queryFn: () => getTweets(),
  staleTime: 5 * 60_000,
  refetchOnWindowFocus: false,
});
