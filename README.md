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

## Development

Needs [Bun](https://bun.sh).

```sh
bun install
bun run dev      # http://localhost:8080
```

Other scripts: `bun run build` (client + Cloudflare-ready server into `.output`),
`bunx vitest run` (tests), `bun run lint`.
