/**
 * A page's HTML as Markdown, for the reader that asks for it with `Accept: text/markdown`.
 *
 * It converts what the components drew rather than rendering the page a second time from the
 * data, so the two cannot drift apart: whatever a browser is shown is what an agent reads.
 *
 * Deliberately not a general HTML parser. It walks the string left to right, keeps a stack of
 * open links so their text can be wrapped once it is complete, and gives every block tag its
 * newlines. That covers the markup a React page writes, and unlike a real parser it cannot throw
 * on a page that is still streaming.
 *
 * A clip keeps its address as well as its still. The poster is already drawn beside the element
 * as an <img>, so repeating it here would show the same picture twice; the file is what the page
 * never says anywhere else, and without it a clip reads as just another picture.
 */

/** Elements that carry no reading, with everything inside them. Icons are SVG by the hundred. */
const DROPPED = /<(head|script|style|svg|noscript|template)\b[^>]*>[\s\S]*?<\/\1>/gi;

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

/** React escapes text and attributes on the way out; a reader should get the characters back. */
function decode(text: string): string {
  return text.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (whole, body: string) => {
    if (body[0] === "#") {
      const code =
        body[1] === "x" || body[1] === "X"
          ? parseInt(body.slice(2), 16)
          : Number.parseInt(body.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : whole;
    }
    return ENTITIES[body.toLowerCase()] ?? whole;
  });
}

/** Tags that end a line of reading rather than sitting inside one. */
const BLOCKS = new Set([
  "address",
  "article",
  "aside",
  "blockquote",
  "dd",
  "details",
  /* The wall is built from divs, so without this every card and every line of copy would run
   * together into one paragraph. */
  "div",
  "dl",
  "dt",
  "fieldset",
  "figcaption",
  "figure",
  "footer",
  "form",
  "header",
  "legend",
  "main",
  "nav",
  "ol",
  "p",
  "pre",
  "section",
  "summary",
  "table",
  "tbody",
  "td",
  "th",
  "thead",
  "tr",
  "ul",
]);

/**
 * Two pieces of reading next to each other. A gap between them on the page is CSS, which the
 * converter never sees, so two words that ended up in separate tags would otherwise run together
 * as "bremlo.ukabout". Punctuation keeps its neighbours as it found them.
 */
function join(left: string, right: string): string {
  if (!left || !right) return left + right;
  const before = left.at(-1) ?? "";
  const after = right.charAt(0);
  if (/\s/.test(before) || /\s/.test(after)) return left + right;
  if (/[A-Za-z0-9)!?\]]/.test(before) && /[A-Za-z0-9(!?[]/.test(after)) return `${left} ${right}`;
  return left + right;
}

/**
 * A tag whose whole subtree is chrome rather than reading: filter chips, the hero strip, a
 * pointer tooltip. The page marks them, so the converter does not have to guess from class
 * names. Screen-reader-only text is the same kind of thing — it exists to announce a control, not
 * to be read — so it is skipped by its class.
 */
const SKIP = /data-markdown="skip"|class="[^"]*\bsr-only\b/i;

/**
 * A card's address in the Markdown, which has no elements to hang an id on otherwise. The page
 * marks the few places a link may jump to, so the converter is not inventing anchors for every
 * element that happens to carry an id.
 */
const ANCHOR = /\sdata-anchor\s*=\s*(?:"([^"]*)"|'([^']*)')/i;

const attribute = (tag: string, name: string): string => {
  const match = new RegExp(`\\s${name}\\s*=\\s*("([^"]*)"|'([^']*)')`, "i").exec(tag);
  return decode(match?.[2] ?? match?.[3] ?? "");
};

export function htmlToMarkdown(html: string): string {
  let out = "";
  /* Open links, innermost last: their text is collected until the tag closes, because Markdown
   * wraps the whole label rather than each word of it. */
  const links: { href: string; text: string }[] = [];
  const append = (text: string) => {
    if (!text) return;
    const open = links[links.length - 1];
    if (open) open.text = join(open.text, text);
    else out = join(out, text);
  };

  /* A skipped subtree is followed by counting its own tag: everything inside goes, however deep
   * it nests, and reading resumes at its closing tag. */
  let skipped: { name: string; depth: number } | null = null;

  const tokens = html.replace(DROPPED, " ").match(/<[^>]*>|[^<]+/g) ?? [];
  for (const token of tokens) {
    if (token[0] !== "<") {
      if (!skipped) append(decode(token));
      continue;
    }
    const name = (/^<\/?\s*([a-zA-Z0-9-]+)/.exec(token)?.[1] ?? "").toLowerCase();
    // Comments and doctypes reach this branch with an empty or bang-prefixed name.
    if (!name) continue;
    const closing = token[1] === "/";
    const selfClosing = token.endsWith("/>");

    if (skipped) {
      if (name === skipped.name && !selfClosing) {
        skipped.depth += closing ? -1 : 1;
        if (skipped.depth === 0) skipped = null;
      }
      continue;
    }
    if (!closing && !selfClosing && SKIP.test(token)) {
      skipped = { name, depth: 1 };
      continue;
    }
    if (!closing) {
      const anchor = ANCHOR.exec(token);
      if (anchor) append(`\n\n<a id="${decode(anchor[1] ?? anchor[2] ?? "")}"></a>\n\n`);
    }

    const heading = /^h([1-6])$/.exec(name);
    if (heading) {
      append(closing ? "\n\n" : `\n\n${"#".repeat(Number(heading[1]))} `);
    } else if (name === "a") {
      if (closing) {
        const open = links.pop();
        if (!open) continue;
        const label = open.text.trim();
        append(open.href ? `[${label || open.href}](${open.href})` : label);
      } else if (!selfClosing) {
        links.push({ href: attribute(token, "href"), text: "" });
      }
    } else if (name === "video") {
      /* The clip's own address, as plain text inside the post's link: Markdown cannot nest one link
       * in another, and the post's link is the one worth keeping. */
      append(attribute(token, "src"));
    } else if (name === "img") {
      const src = attribute(token, "src");
      if (src) append(`![${attribute(token, "alt")}](${src})`);
    } else if (name === "br") {
      append("\n");
    } else if (name === "hr") {
      append("\n\n---\n\n");
    } else if (name === "li") {
      if (!closing) append("\n- ");
    } else if (name === "strong" || name === "b") {
      append("**");
    } else if (name === "em" || name === "i") {
      append("*");
    } else if (name === "code") {
      append("`");
    } else if (BLOCKS.has(name)) {
      append("\n\n");
    }
  }
  // A page cut off mid-link still gives up the text and address it had.
  while (links.length) {
    const open = links.pop()!;
    append(open.href ? `[${open.text.trim() || open.href}](${open.href})` : open.text);
  }

  return `${out
    .replace(/[ \t]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()}\n`;
}
