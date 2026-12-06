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

A post that 50 readers open in a UTC day carries a small **Trending** mark. The
counts need a store that outlives a single server instance:

| Binding | Store | Notes |
| --- | --- | --- |
| `DB` (or `TRENDING_DB`) | D1 | Preferred. The `trending_clicks` table is created on first use. |
| `TRENDING_KV` (or `KV`) | KV | Used when there is no D1 binding; keys expire after two days. |

With neither binding the counts live in the memory of one instance: they reset on
every deploy and are not shared between instances, so the mark will rarely show.
Bind one of them in `wrangler.toml` (or the Pages dashboard) to make it durable.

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
