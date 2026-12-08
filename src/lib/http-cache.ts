/**
 * Conditional requests, for the answers that are cheap to rebuild but not free to send.
 *
 * A page read as Markdown, a search answer and the skill file are the same bytes until the
 * archive or the copy changes, so a reader that already has them asks again with the tag it was
 * given and gets a `304` instead of the text. The tag is weak and built from a cheap hash: this is
 * a transfer saving, not a signature, and no client is asked to trust it for anything else.
 */

/** FNV-1a, 32 bit: one pass over the text, and a tag that changes when a byte does. */
function hash(text: string): string {
  let value = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    value ^= text.charCodeAt(index);
    value = Math.imul(value, 0x01000193);
  }
  return (value >>> 0).toString(16).padStart(8, "0");
}

/** A weak validator. The length is in it too, so two bodies that collide in the hash still differ. */
export function weakEtag(body: string): string {
  return `W/"${body.length.toString(16)}-${hash(body)}"`;
}

/** Whether the request already holds this body, by tag or by `*`. */
export function isFresh(request: Request, etag: string): boolean {
  const header = request.headers.get("if-none-match");
  if (!header) return false;
  return header.split(",").some((tag) => {
    const value = tag.trim();
    return value === etag || value === "*";
  });
}

/**
 * The answer, or its `304` when the reader already has it. An answer that must not be stored is
 * never replaced by a `304`: a cache that was told to keep nothing should get the text again.
 */
export function conditional(response: Response, request: Request): Response {
  const etag = response.headers.get("etag");
  if (!etag) return response;
  if (/no-store/i.test(response.headers.get("cache-control") ?? "")) return response;
  if (!isFresh(request, etag)) return response;
  return new Response(null, { status: 304, headers: response.headers });
}
