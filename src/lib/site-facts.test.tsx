import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { GroundingPage } from "@/routes/grounding";
import { SITE_AUTHOR } from "@/lib/seo";
import {
  CORE_FACTS,
  FACTS_REVIEWED,
  FACTS_REVIEWED_LABEL,
  FAQ,
  PAGE_DESCRIPTION,
  PUBLISHED,
  SITE_CONTACT,
  SITE_PROFILES,
  SITE_PUBLISHER_SKILLS,
  groundingJsonLd,
} from "@/lib/site-facts";

afterEach(cleanup);

/** The node of one @type out of the graph, so a test can talk about one entity at a time. */
const node = (type: string) => {
  const found = groundingJsonLd()["@graph"].find((entry) => entry["@type"] === type);
  if (!found) throw new Error(`no ${type} in the graph`);
  return found as Record<string, unknown>;
};

describe("the site's fact page", () => {
  it("shows every fact, question and profile the markup states", () => {
    render(<GroundingPage />);

    for (const fact of CORE_FACTS) {
      expect(screen.getByText(fact.label)).toBeInTheDocument();
      // A value can sit in more than one place: the review date is a fact and the footer's <time>.
      expect(screen.getAllByText(fact.value).length).toBeGreaterThan(0);
    }
    for (const item of FAQ) {
      expect(screen.getByText(item.q)).toBeInTheDocument();
      expect(screen.getByText(item.a)).toBeInTheDocument();
    }
    for (const profile of SITE_PROFILES) {
      expect(screen.getByRole("link", { name: profile.label })).toHaveAttribute(
        "href",
        profile.href,
      );
    }
    // The review date is on the page as a person reads it, not only as an ISO value.
    expect(screen.getAllByText(FACTS_REVIEWED_LABEL).length).toBeGreaterThanOrEqual(2);
  });

  it("mirrors the visible facts in JSON-LD instead of saying more", () => {
    const site = node("WebSite");
    const person = node("Person");
    const page = node("WebPage");
    const faq = node("FAQPage");

    expect(site).toMatchObject({ name: "tweetfolio", inLanguage: "en", isAccessibleForFree: true });
    expect(person).toMatchObject({ name: SITE_AUTHOR, email: SITE_CONTACT });
    expect(person["sameAs"]).toEqual(SITE_PROFILES.map((profile) => profile.href));
    // The craft row is on the page, so the skills behind it belong in the person's markup too.
    expect(person["knowsAbout"]).toEqual([...SITE_PUBLISHER_SKILLS]);
    expect(page).toMatchObject({
      datePublished: PUBLISHED,
      lastReviewed: FACTS_REVIEWED,
      dateModified: FACTS_REVIEWED,
      description: PAGE_DESCRIPTION,
    });
    // The address is settled, so the nodes name it rather than leave a crawler to guess which host
    // it read the page from.
    expect(site["url"]).toBe("https://tweetfolio.fyi");
    expect(page["url"]).toBe("https://tweetfolio.fyi/grounding");
    expect(site["@id"]).toBe("https://tweetfolio.fyi/#website");

    const questions = (
      faq["mainEntity"] as { name: string; acceptedAnswer: { text: string } }[]
    ).map((q) => ({
      q: q.name,
      a: q.acceptedAnswer.text,
    }));
    expect(questions).toEqual(FAQ.map((item) => ({ q: item.q, a: item.a })));
  });

  it("names the entity specifically and uses absolute urls a crawler can resolve", () => {
    const graph = groundingJsonLd()["@graph"];

    // A generic WebPage alone would say nothing about who or what this is.
    expect(graph.map((entry) => entry["@type"])).toEqual(
      expect.arrayContaining(["WebSite", "Person", "WebPage", "FAQPage"]),
    );
    expect(FACTS_REVIEWED).toMatch(/^\d{4}-\d{2}-\d{2}$/);

    const urls = JSON.stringify(groundingJsonLd()).match(/https?:\/\/[^"]+/g) ?? [];
    expect(urls.length).toBeGreaterThan(0);
    for (const url of urls) expect(url.startsWith("https://")).toBe(true);
  });
});
