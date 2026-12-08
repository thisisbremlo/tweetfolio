/*
 * The one skill this site publishes, and the index that names it.
 *
 * The digest is taken from the served text at response time. A hash written down by hand is a lie
 * after the first edit, and the client verifying it would refuse the file.
 */
import { SITE_DESCRIPTION, SITE_NAME } from "./seo";

/** The index schema this file is written in, as the discovery RFC spells it. */
export const SKILLS_SCHEMA = "https://schemas.agentskills.io/discovery/0.2.0/schema.json";
export const SKILL_PATH = `/.well-known/agent-skills/${SITE_NAME}/SKILL.md`;

/** One sentence for the index and for the frontmatter, because the RFC asks them to match. */
export const SKILL_DESCRIPTION = `${SITE_NAME}: a hand-picked archive of design posts published on X. Use when a question needs current design, interface or motion references, or when citing what the archive publishes. Every page is also served as Markdown, and every card links to its original post.`;

/** The skill itself: what the site is, how to read it, and what it does not offer. Every line is
 *  checkable by opening the site, which is the only kind of instruction worth loading into an
 *  agent's context. */
export function skillMarkdown(): string {
  return `---
name: ${SITE_NAME}
description: ${JSON.stringify(SKILL_DESCRIPTION)}
---

# ${SITE_NAME}

${SITE_DESCRIPTION}

Every card is a post published on X, kept with its picture or clip and its author, and links to
the original status. One designer curates the archive, so it is a selection rather than a feed.

## Reading a page

- Send \`Accept: text/markdown\` to get the page as Markdown instead of HTML; the answer carries
  \`x-markdown-tokens\`, the convention's estimate at four characters to a token, and an
  \`ETag\` — send it back as \`If-None-Match\` and an unchanged page answers \`304\`.
- \`/\` is the archive. Filters live in the query string: \`q\`, \`cat\`, \`tag\`, \`author\`,
  \`sort\` (\`curated\`, \`newest\`, \`oldest\`, \`author-az\`, \`author-za\`, \`featured\`,
  \`trending\`) and \`view\` (\`list\` or \`grid\`).
- This file is \`${SKILL_PATH}\`; the index that lists it is
  \`/.well-known/agent-skills/index.json\`.
- \`/sitemap.xml\` lists every page a reader can land on, and \`/llms.txt\` is the same map in
  one flat file for a reader that starts there.
- \`/.well-known/search?q=<words>\` searches the archive and the site's pages by keyword and
  answers Markdown: one line per post, with the matched words, the author, the date, the category
  and the tags. One request instead of reading the wall. Each result links to the post's card in
  the archive (\`/?q=<the same words>#post-<id>\`), and the card links to the original status on X.
- \`QUERY /.well-known/search\` asks the same thing in the body: plain text, or
  \`{"q": "<words>"}\` with \`Content-Type: application/json\`. Same answer, same statuses.
- \`/search-api\` is the endpoint's manual: both methods, every status, its headers and limits.
  The answer ends with the time the archive was read, so its age is part of the citation.

## Facts to quote

- \`/grounding\` is the fact sheet: name, author, what the site is, what it is not. The homepage
  names it in a \`Link: rel="describedby"\` header.
- \`robots.txt\` declares Content Signals: search and AI input are welcome, training a model on
  the archive is not.

## Media and credit

- Pictures and clips are hosted under \`media/<author>/<post>/\` on jsDelivr. A clip is an
  \`.mp4\`; its still is the \`.jpg\` beside it.
- Credit the author and link the X status the card carries. A still is not the clip: do not
  describe a video post as a photograph.

## What this site does not offer

No general API, no account, no live feed: the search endpoint above is the one interface for a
machine, and it searches the archive rather than the web. An entry appears once the curator
publishes it, so read the archive as what the site shows at the time.
`;
}

/** Lowercase hex, the only shape the digest field takes. */
async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** The index, written fresh each time so the digest is always the artifact's own. */
export async function agentSkillsIndex(): Promise<string> {
  const index = {
    $schema: SKILLS_SCHEMA,
    skills: [
      {
        name: SITE_NAME,
        type: "skill-md",
        description: SKILL_DESCRIPTION,
        url: SKILL_PATH,
        digest: `sha256:${await sha256(skillMarkdown())}`,
      },
    ],
  };
  return `${JSON.stringify(index, null, 2)}\n`;
}
