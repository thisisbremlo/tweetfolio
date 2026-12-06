/* One description for the page, the Open Graph card and whatever an answer engine quotes,
 * because three drifting versions of the same sentence is how a site stops being one thing.
 * It leads with the words people search for (design gallery, design inspiration, design
 * references, UI/UX) and then says the factual part an engine needs to cite it: hand-picked
 * posts from X, chosen by a designer. 154 characters, so Google shows it whole. */
export const SITE_DESCRIPTION =
  "tweetfolio: a hand-picked design gallery of the best posts on X. Design inspiration, interface details and design references, curated by a UX/UI designer.";

/* Lowercase, deliberately: the name is set that way everywhere it appears, and nothing else
 * on the site follows it. */
export const SITE_NAME = "tweetfolio";

/* One spelling of the author for every surface: the meta tag and the JSON-LD both read this,
 * so the byline cannot end up as "bremlo" in one place and "Benjamin" in another. */
export const SITE_AUTHOR = "Benjamin Michael Bremer";

/* The one address the site is published at. Every absolute URL the markup states is built from
 * it, so a move means one edit here and nowhere else. */
export const SITE_URL = "https://tweetfolio.fyi";

/* The same three facts as the description, in the shape a crawler can read. */
export const SITE_JSON_LD = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: SITE_NAME,
  description: SITE_DESCRIPTION,
  url: SITE_URL,
  author: { "@type": "Person", name: SITE_AUTHOR },
};
