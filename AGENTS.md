## Archive data
- Post list comes from a Notion data source (first shared one, or NOTION_DATA_SOURCE_ID) queried directly through api.notion.com with the integration secret in NOTION_API_KEY; any property containing an x.com/twitter.com status URL is the link, multi_select = style tags (left sidebar), select = category (segmented control). Why: owner curates in Notion.
- Sponsors live in src/lib/sponsors.ts and appear in three slots: intro list, sticky right rail, every 9th grid card. Why: monetization placements.
- Tweet media is resolved server-side through the public api.fxtwitter.com endpoint. Why: no X API key needed for thumbnails/videos.
