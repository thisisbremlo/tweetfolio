/**
 * Whether a request would rather have the page as Markdown than as HTML.
 *
 * Read out of the `Accept` header itself, weights and all, because a browser asks for text/html
 * and an agent asks for text/markdown. A request that states no preference keeps the HTML: that
 * is the page's own form, and the one the router renders.
 */
export function prefersMarkdown(accept: string | null): boolean {
  if (!accept) return false;

  const quality = (type: string): number => {
    for (const part of accept.split(",")) {
      const [range, ...params] = part.split(";").map((piece) => piece.trim().toLowerCase());
      if (range !== type) continue;
      const weight = params.find((param) => param.startsWith("q="));
      const value = weight ? Number(weight.slice(2)) : 1;
      return Number.isFinite(value) ? value : 1;
    }
    return 0;
  };

  const markdown = quality("text/markdown");
  // `text/markdown, text/html;q=0.9` asks for markdown first; the reverse keeps the page.
  return markdown > 0 && markdown >= quality("text/html") && markdown >= quality("*/*");
}
