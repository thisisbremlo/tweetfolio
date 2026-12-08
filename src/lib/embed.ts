import { SITE_NAME } from "./seo";

/**
 * The card on someone else's page.
 *
 * An embed is a plain HTML file with its own small stylesheet and no application script: the
 * site that shows it pays for one page, not for the wall's search, filters and shelf. The oEmbed
 * answer is the machine's way to the same file, so a blog can paste a link and let its own setup
 * build the iframe.
 */
export const EMBED_PATH = "/embed";
export const OEMBED_PATH = "/oembed";

/** One size for every embed, so a page can reserve the room before the card arrives. */
export const EMBED_WIDTH = 420;
export const EMBED_HEIGHT = 560;

export type EmbedMedia = {
  type: "photo" | "video";
  src: string;
  poster: string | null;
  width: number;
  height: number;
};

export type EmbedPost = {
  id: string;
  url: string;
  text: string;
  authorName: string;
  authorHandle: string;
  media: EmbedMedia | null;
};

const ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

const esc = (value: string) => value.replace(/[&<>"']/g, (char) => ESCAPES[char] ?? char);

const oneLine = (value: string) => value.replace(/\s+/g, " ").trim();

function clip(value: string, max: number): string {
  const text = oneLine(value);
  return text.length <= max ? text : `${text.slice(0, max - 1).trimEnd()}…`;
}

const origin = (base: string) => base.replace(/\/+$/, "");

/** The address an embed lives at, for the snippet and the oEmbed answer. */
export const embedUrl = (base: string, id: string) => `${origin(base)}${EMBED_PATH}/${id}`;

/**
 * The snippet a reader copies onto their page. It names the production host, not the one the
 * reader happens to be on: a card copied from a preview belongs on the published site.
 */
export function embedSnippet(base: string, id: string): string {
  return [
    `<iframe src="${embedUrl(base, id)}"`,
    ` width="${EMBED_WIDTH}" height="${EMBED_HEIGHT}"`,
    ` style="border:0;border-radius:14px"`,
    ` loading="lazy" title="A post from the ${SITE_NAME} archive"></iframe>`,
  ].join("");
}

const STYLE = `
  :root { color-scheme: dark; }
  * { box-sizing: border-box; }
  html, body { margin: 0; }
  body {
    background: #151515; color: #ececec; padding: 12px;
    font: 14px/1.45 ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
    -webkit-font-smoothing: antialiased;
  }
  .card { background: #1c1c1c; border-radius: 14px; overflow: hidden; }
  .media { display: block; background: #262626; }
  .media img, .media video { display: block; width: 100%; max-height: 380px; object-fit: cover; }
  .body { padding: 12px 14px 14px; }
  .meta { display: flex; align-items: baseline; gap: 8px; }
  .who { color: #ececec; font-weight: 600; text-decoration: none; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .who span { color: #9c9c9c; font-weight: 400; }
  .brand { margin-left: auto; color: #9c9c9c; font-size: 12px; text-decoration: none; }
  .text { margin: 8px 0 0; color: #c9c9c9; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
  .open { display: inline-block; margin-top: 10px; color: #ececec; font-size: 12px; text-decoration: underline; text-underline-offset: 3px; }
  .empty { padding: 20px; color: #9c9c9c; }
  .empty a { color: #ececec; }
`;

/** One page, whether or not the card is there: a missing card still says where it went. */
export function embedHtml(base: string, post: EmbedPost | null): string {
  const at = origin(base);
  const title = post
    ? `${post.authorName || "A post"} — ${SITE_NAME}`
    : `Not in the archive — ${SITE_NAME}`;

  const body = post
    ? `<article class="card">
    <a class="media" href="${esc(post.url)}" target="_blank" rel="noreferrer">
      ${mediaHtml(post)}
    </a>
    <div class="body">
      <div class="meta">
        <a class="who" href="${at}/?author=${encodeURIComponent(post.authorHandle)}" target="_top">
          ${esc(post.authorName || "A post")}
          ${post.authorHandle ? `<span>@${esc(post.authorHandle)}</span>` : ""}
        </a>
        <a class="brand" href="${at}/" target="_top">${SITE_NAME}</a>
      </div>
      ${post.text ? `<p class="text">${esc(clip(post.text, 240))}</p>` : ""}
      <a class="open" href="${esc(post.url)}" target="_blank" rel="noreferrer">Open the post on X</a>
    </div>
  </article>`
    : `<div class="card empty">
    <p>This card is not in the archive.</p>
    <p><a href="${at}/" target="_top">See the archive</a></p>
  </div>`;

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${esc(title)}</title>
<style>${STYLE}</style>
</head>
<body>
  ${body}
</body>
</html>
`;
}

function mediaHtml(post: EmbedPost): string {
  const media = post.media;
  if (!media) return "";
  const alt = esc(clip(post.text, 80));
  if (media.type === "video") {
    /* Muted and inline, so a browser may start it without asking; a poster stands in until the
     * first frame can be drawn. */
    return `<video src="${esc(media.src)}"${
      media.poster ? ` poster="${esc(media.poster)}"` : ""
    } autoplay muted loop playsinline preload="metadata"></video>`;
  }
  return `<img src="${esc(media.src)}" alt="${alt}" loading="lazy" width="${media.width}" height="${media.height}">`;
}

/** The oEmbed answer, built from the same numbers the snippet states. */
export function oembedJson(base: string, post: EmbedPost): string {
  const at = origin(base);
  return JSON.stringify({
    version: "1.0",
    type: "rich",
    provider_name: SITE_NAME,
    provider_url: at,
    title: `${post.authorName || "A post"}: ${clip(post.text, 70)}`,
    author_name: post.authorName || undefined,
    author_url: post.authorHandle ? `https://x.com/${post.authorHandle}` : undefined,
    width: EMBED_WIDTH,
    height: EMBED_HEIGHT,
    html: embedSnippet(at, post.id),
  });
}
