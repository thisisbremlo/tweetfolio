# Tweet Design Mosaic

https://directoryyy.com/

A curated archive of the coolest design posts on X: a Notion database of post
links, rendered as a masonry wall of pictures and clips. Clicking a card opens
the post on X.

## Where the data comes from

- **Posts** — a Notion database queried server-side through the Notion API. Any
  property holding an x.com/twitter.com status URL is the post link, a
  `multi_select` shapes the tag row and a `select` the category tabs.
- **Media** — resolved through the public `api.fxtwitter.com` endpoint, so no X
  API key is needed.

### Environment

| Variable | Needed | Meaning |
| --- | --- | --- |
| `NOTION_API_KEY` | yes | Secret of a Notion internal integration. The database must be shared with that integration. |
| `NOTION_DATA_SOURCE_ID` | no | Pins one data source. Without it the first data source the integration can see is used. |

Set them in the hosting environment (or a local, untracked `.env` for dev).
Without `NOTION_API_KEY` the site says it is not connected and shows one sample
entry instead of an empty page.

### Trending counts (optional bindings)

The three posts readers open most in a UTC day carry a small **Trending** mark; a
post needs at least five opens to be considered at all, so a quiet day marks
nothing. The counts need a store that outlives a single server instance:

| Binding | Store | Notes |
| --- | --- | --- |
| `DB` (or `TRENDING_DB`) | D1 | Preferred. The `trending_clicks` and `click_guards` tables are created on first use. |
| `TRENDING_KV` (or `KV`) | KV | Used when there is no D1 binding; the day's counts are one key that expires after two days. |

An open only counts when it is a post the archive shows, and each client gets four
counted opens per day — below the floor on purpose, so one script cannot carry a
post onto the mark by itself. The client is the address Cloudflare saw, hashed
with the day and cut to 64 bits, next to one integer; no address is stored.

With neither binding the counts live in the memory of one instance: they reset on
every deploy and are not shared between instances, so the mark will rarely show.
Bind one of them in `wrangler.toml` (or the Pages dashboard) to make it durable.

### Interaction counts (optional, D1 only)

Filters, searches, post and sponsor opens are counted in D1, one row per day,
event and label in `events` — a counter, not a log: no reader, no session, no free
text. That is what tells you which sponsor slot earned its place and which filters
people actually use, weeks later. Without a D1 binding the events go to the host's
log as JSON lines instead, exactly like before.

### Archive cache (optional, same binding)

The resolved archive — every Notion row plus the preview of each post — is stored as
one JSON value in KV (`archive:v1`), so a fresh instance answers from it instead of
walking Notion and calling fxtwitter once per post again. Copies younger than five
minutes are served as they are; older ones are served while a refresh replaces them
behind the response (stale-while-revalidate), and a copy older than six hours is
announced in the page as the last saved one.

The cache reads the first KV namespace it finds: `ARCHIVE_KV`, `CACHE_KV`,
`TRENDING_KV` or `KV`. One namespace can serve both jobs, so the click binding above
is enough. Free plan sizing is comfortable: the archive is one value (a few hundred
KB at hundreds of posts, written once per refresh — at most a handful per hour) and
it is read once per cold instance, against KV's 1.000 writes and 100.000 reads per
day. It is kept for 14 days and then dropped if nothing refreshes it.

## Deploying to Cloudflare Pages

`bun run build` produces a Pages-ready project in `dist`: the server as the Pages
Worker in `dist/_worker.js` and the static files next to it. `wrangler.toml` names
that directory, pins the compatibility date and flags (`nodejs_compat`), and is
where the bindings above are declared.

```sh
bun run build
bunx wrangler pages dev dist   # same Worker on the local runtime, http://localhost:8788
bunx wrangler pages deploy     # uploads dist with wrangler.toml's project settings
```

Or connect the repository in the Pages dashboard instead: build command
`bun run build`, output directory `dist`. Either way add `NOTION_API_KEY` (and
`NOTION_DATA_SOURCE_ID` if you pinned one) under Settings → Variables and Secrets
for the environment; local dev keeps them in an untracked `.env`.

## Development

Needs [Bun](https://bun.sh).

```sh
bun install
bun run dev      # http://localhost:8080
```

Other scripts: `bun run build` (client + Pages Worker into `dist`),
`bunx vitest run` (tests), `bun run lint`.
