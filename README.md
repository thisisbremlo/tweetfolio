# Tweet Design Mosaic

A curated archive of the coolest design posts on X: a Notion database of post
links, rendered as a masonry wall of pictures and clips. Clicking a card opens
the post on X.

## Where the data comes from

- **Posts** — a Notion database queried server-side through the Notion API. Any
  property holding an x.com/twitter.com status URL is the post link, a
  `multi_select` shapes the tag row and a `select` the category tabs.
- **Media** — resolved once, when a post is published from `/admin`: the file is
  downloaded, committed under `media/` and served from jsDelivr, and the URL is kept
  in the row's `Preview` column. The site itself never calls a third party.

### Notion properties

Use these names and types. Each type is read once, so one field per type: a second
`rich_text` property or a second checkbox is ignored, not merged.

| Property | Type | Needed | Read as |
| --- | --- | --- | --- |
| `Name` | Title | yes | The card's title. `/admin` fills it from the post text; a row needs one to show up. |
| `Link` | URL | yes | The post. Any `url` property holding an x.com or twitter.com status link works, so an older name keeps working. A row without one is skipped. |
| `Preview` | Rich text | for `/admin` | The published card: the jsDelivr URLs of the downloaded media. A row without it renders as "Preview unavailable". |
| `Featured` | Checkbox | no | Marks a post the curator wants in the hero fan. `Pinned` and `Pin` are accepted too; `Fan` is not. |
| `Tags` | Multi-select | no | The tag row on the card. The options you define are the tags a reader can filter by. |
| `Category` | Select | no | The category tabs above the wall. |
| `Added date` | Date | no | When the post sits on the timeline: the row's date wins over the date in the X post, and an empty field falls back to the post's own date. |

The database must be shared with the integration (**···** → **Connections** on the database page,
or **Add connections** on the integration's page). Until it is, Notion answers `404
object_not_found` for every id, and the site says it cannot load posts.

### Environment

| Variable | Needed | Meaning |
| --- | --- | --- |
| `NOTION_API_KEY` | yes | Secret of a Notion internal integration. The database must be shared with that integration. |
| `NOTION_DATA_SOURCE_ID` | no | The data source to read. The database id from the Notion URL works too: it is resolved to the first data source that database holds. Without it the first data source the integration can see is used. |
| `GITHUB_TOKEN` | for /admin | Repository token with `contents:write`; commits the downloaded media. |
| `GITHUB_CLIENT_ID` | for /admin | GitHub OAuth app id; signs the owner in. |
| `GITHUB_CLIENT_SECRET` | for /admin | The same app's secret; also signs the admin session cookie. |

Set them in the hosting environment (or a local, untracked `.env` for dev).
Without `NOTION_API_KEY` the site says it is not connected and shows one sample
entry instead of an empty page.

### Trending and interaction counts (no store)

The three posts readers open most in a UTC day carry a small **Trending** mark; a
post needs at least five opens to be considered at all, so a quiet day marks
nothing. The counts live in the memory of the instance that received the opens:
if it changes or the site is deployed, they start again from zero, and two
instances do not see each other's opens. The mark is therefore a hint at what
people open, not a ranking — the deliberate trade for not keeping a database and
a namespace alive for two counters.

An open only counts when it is a post the archive shows, and each client gets four
counted opens per day — below the floor on purpose, so one script cannot carry a
post onto the mark by itself. The client is the address Cloudflare saw, hashed
with the day and cut to 64 bits, and it is compared in memory; no address is
stored or written anywhere.

Filters, searches, post and sponsor opens are written as one JSON line each
(`[event] {...}`) to the host's log: no reader, no session, no free text. Host logs
rotate, so read them as a near-term signal rather than a report for later.

### Archive cache (optional KV binding)

The resolved archive — every Notion row plus the preview of each post — is stored as
one JSON value in KV (`archive:v1`), so a fresh instance answers from it instead of
walking Notion again. Copies younger than five
minutes are served as they are; older ones are served while a refresh replaces them
behind the response (stale-while-revalidate), and a copy older than six hours is
announced in the page as the last saved one.

The cache reads the first KV namespace it finds: `ARCHIVE_KV`, `CACHE_KV`,
`TRENDING_KV` or `KV`; `wrangler.toml` binds it as `ARCHIVE_KV`. Free plan sizing is comfortable: the archive is one value (a few hundred
KB at hundreds of posts, written once per refresh — at most a handful per hour) and
it is read once per cold instance, against KV's 1.000 writes and 100.000 reads per
day. It is kept for 14 days and then dropped if nothing refreshes it.

## Publishing a post (/admin)

`/admin` is the only way a post enters the archive, and the only place that talks to X.

1. **Sign in with GitHub.** The OAuth callback is `<origin>/admin/auth`, and only the
   login `thisisbremlo` is accepted — anyone else is refused before a session exists.
2. **Paste the post link.** The server resolves it once through the public preview
   endpoint, downloads **every** picture or clip the post carries, commits them under
   `media/<author>/<post>/` and creates the row in Notion with the jsDelivr URLs inside
   the `Preview` column. The post text becomes the row's title. One folder per author,
   one per post, one file per medium (`1-photo-…` … `4-photo-…` for a carousel,
   `video-…` and `poster-…` for a clip, each with a hash), so an author with forty posts
   keeps forty folders and no two posts can collide. The files of one post land in a
   single commit; a post too large for one commit is split into packages of at most
   8 MB, each its own commit, so a push goes through instead of failing.
   **Size:** a picture is re-encoded on the way in through Cloudflare Images — width
   capped at 1600px, WebP at quality 82, taken from the original upload. On Pages the
   Images binding is not available, so the re-encode rides the outbound fetch
   (`cf: { image: … }`); a Worker with an `IMAGES` binding uses the binding instead,
   and only when neither answers does the pipeline host X's `large` variant as it is.
   The extension of the committed file says which happened: `.webp` means it was
   re-encoded, `.jpg` means it was not. A clip is **not** re-encoded — a Worker has no
   video encoder — so it ships as it arrives, and one above 20 MB is refused with its
   size rather than dropped silently.
3. **Wait for the refresh** (at most five minutes). From then on the card is drawn
   from the row, with no request to anyone else.

The data source needs a text property named `Preview` (that is where the card is
kept), plus the URL property the archive already reads links from and a title
property. jsDelivr refuses files above 20 MB, so a larger clip is reported back
instead of being half-published. The repository has to be **public**, or jsDelivr
cannot serve `media/`.

Rows that predate `/admin` have no stored card. **Fill five** works through them, one
invocation per five posts; until then they render as "Preview unavailable" instead of
disappearing from the wall.

### Image transformations

Nothing has to be installed for the re-encode. Every Cloudflare account starts on the
Images **Free** plan, which includes transformations of images stored elsewhere: 5,000
unique transformations a month, then $0.50 per 1,000. One published picture costs one,
and the pipeline always asks for the same width and quality, so re-publishing a post is
not billed again.

- Check the account shows the Free (or Paid) Images plan under **Images** in the
dashboard. If transformations were switched off for the zone, the request comes back
untransformed, the pipeline notices (it asked for WebP and did not get it) and hosts
X's `large` variant instead — a post always publishes.
- Error `9422` in a publish means the monthly allowance is used up; that picture falls
  back the same way. Buying the Images Paid plan lifts the ceiling.
- The `IMAGES` binding (`[images] binding = "IMAGES"`) is **Workers-only**: Cloudflare
  Pages does not accept that key in `wrangler.toml`, so it is deliberately not in this
  file. `src/lib/compress.server.ts` uses it automatically if the app ever moves to a
  Worker; on Pages the `cf.image` fetch path does the same work.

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
`bun run build`, output directory `dist`.

While `wrangler.toml` owns the project, the variables that are not secrets are its
`[vars]` table — and the dashboard will point you back here if you try to edit them
there. The three secrets cannot live in a committed file:

```sh
bunx wrangler pages secret put NOTION_API_KEY --project-name tweetfolio
bunx wrangler pages secret put GITHUB_CLIENT_SECRET --project-name tweetfolio
bunx wrangler pages secret put GITHUB_TOKEN --project-name tweetfolio
```

Local dev keeps all of them in an untracked `.env`.

## Development

Needs [Bun](https://bun.sh).

```sh
bun install
bun run dev      # http://localhost:8080
```

Other scripts: `bun run build` (client + Pages Worker into `dist`),
`bunx vitest run` (tests), `bun run lint`.
