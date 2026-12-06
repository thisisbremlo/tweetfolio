import { createFileRoute } from "@tanstack/react-router";

import { Bullets, LegalPage, LegalSection, LINK, Mail } from "@/components/legal-page";
import { legalHead, legalPage } from "@/lib/legal";
import { SITE_NAME } from "@/lib/seo";
import { SUBMISSION_RETENTION_DAYS } from "@/lib/submission";

const PAGE = legalPage("/terms");

export const Route = createFileRoute("/terms")({
  head: () => legalHead(PAGE),
  component: TermsPage,
});

/**
 * The rules for reading the archive, kept as short as the site is. Nothing here narrows a
 * mandatory right, and nothing pretends the archive is a service with an uptime promise.
 */
function TermsPage() {
  return (
    <LegalPage
      page={PAGE}
      standfirst={
        <p>
          These are the rules for using {SITE_NAME}. They are short because the site is: a free
          archive you read without an account.
        </p>
      }
    >
      <LegalSection title="Using the site means accepting these terms">
        <p>
          By reading {SITE_NAME}, you agree to these terms. If you do not agree with them, please do
          not use the site. They apply to every page, including the legal pages and the submission
          form.
        </p>
      </LegalSection>

      <LegalSection title="What the service is">
        <p>
          {SITE_NAME} is a free, hand-curated archive of design posts published on X. It needs no
          account, sells nothing, and is run by one person as an editorial project. It is not a
          social network, a news service, an official X product, or a complete index of anything.
        </p>
        <p>
          The archive is a selection made by the curator. A post that is missing is not an error,
          and a post that is present is not an endorsement of its author or of anything the post
          says.
        </p>
      </LegalSection>

      <LegalSection title="Acceptable use">
        <Bullets>
          <li>Read the archive, share links to it, and save posts to your shelf.</li>
          <li>
            Do not attack, overload or probe the site, or attempt to reach the publishing area
            without being its owner.
          </li>
          <li>
            Do not collect the archive or its media systematically, or use the site to build a
            mirror or a dataset, without asking first.
          </li>
          <li>
            Do not use the submission form for spam, for links that are not posts, or for anything
            unlawful.
          </li>
          <li>Do not present the archive, its name or its design as your own.</li>
        </Bullets>
        <p>
          Access may be blocked where these rules are broken. Nothing here obliges the site to keep
          serving anyone in particular.
        </p>
      </LegalSection>

      <LegalSection title="Content and ownership">
        <p>
          The posts, pictures and clips in the archive belong to their authors. The site's own
          design, code, texts and curation belong to Benjamin Michael Bremer. Both are explained in
          the{" "}
          <a href="/copyright" className={LINK}>
            copyright policy
          </a>
          , and an author can have a card removed through the{" "}
          <a href="/takedown" className={LINK}>
            takedown policy
          </a>
          .
        </p>
      </LegalSection>

      <LegalSection title="Links to other sites">
        <p>
          Cards link to X, sponsor cards link to the sponsor's site, and the site links to the
          publisher's profiles. Those sites are not under this site's control: their own terms and
          privacy policies apply from the moment you follow a link, and no responsibility is taken
          for their content or their handling of your data.
        </p>
      </LegalSection>

      <LegalSection title="Advertising">
        <p>
          Paid placements are labelled <span className="text-foreground">Ad</span> before the click.
          A sponsor pays for a slot and does not choose what joins the archive or what the curator
          writes. Sponsorship links carry campaign parameters so the sponsor can count the visit in
          their own analytics; the{" "}
          <a href="/privacy" className={LINK}>
            privacy policy
          </a>{" "}
          describes this.
        </p>
      </LegalSection>

      <LegalSection title="Availability and changes">
        <p>
          The site is offered as it is and as available. There is no uptime promise: it may be
          unavailable while it is updated, and it may change, lose posts, or be discontinued at any
          time. Posts can be removed by their authors, by the curator, or because a link stopped
          working.
        </p>
        <p>
          These terms may change. The date at the top of this page moves when they do, and using the
          site after a change means accepting the version then published.
        </p>
      </LegalSection>

      <LegalSection title="No warranty">
        <p>
          The archive is provided without warranties of any kind, to the extent the law allows.
          There is no promise that a page is accurate, complete, current, uninterrupted or free of
          errors, or that a card shows a post as its author would want it shown. The curator
          corrects mistakes when they are pointed out, but does not guarantee a result.
        </p>
        <p>
          Nothing on the site is professional advice — legal, financial or otherwise. It is a
          selection of design work to look at.
        </p>
      </LegalSection>

      <LegalSection title="Limitation of liability">
        <p>
          Liability for intent, gross negligence, injury to life, body or health, and liability
          under mandatory statutory provisions is unaffected. Within that limit, the site is not
          liable for indirect or consequential loss, lost profit, or loss caused by relying on a
          card, a link or a statement on the site.
        </p>
        <p>
          For slight negligence, liability exists only for the breach of an essential duty — one
          whose breach would make achieving the purpose of these terms impossible — and is limited
          to the damage typical for this kind of site. Nothing in these terms excludes liability
          that cannot be excluded by law.
        </p>
      </LegalSection>

      <LegalSection title="Privacy">
        <p>
          What the site processes, and the rights you have over it, are set out in the{" "}
          <a href="/privacy" className={LINK}>
            privacy policy
          </a>
          . In short: no account, no tracking cookie, no analytics product, and one form whose
          entries expire after {SUBMISSION_RETENTION_DAYS} days.
        </p>
      </LegalSection>

      <LegalSection title="Governing law">
        <p>
          These terms are governed by the law of the Federal Republic of Germany. If you are a
          consumer, the mandatory protections of the law of the country where you live are not
          affected by this choice. The statutory rules decide where a dispute is heard.
        </p>
      </LegalSection>

      <LegalSection title="Contact">
        <p>
          Questions about these terms go to <Mail />. The{" "}
          <a href="/legal" className={LINK}>
            legal notice
          </a>{" "}
          names the provider of the site.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
