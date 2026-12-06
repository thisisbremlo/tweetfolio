import { createFileRoute } from "@tanstack/react-router";

import { LegalPage, LegalSection, LINK, Mail, OperatorBlock } from "@/components/legal-page";
import { legalHead, legalPage } from "@/lib/legal";
import { SITE_NAME } from "@/lib/seo";

const PAGE = legalPage("/legal");

export const Route = createFileRoute("/legal")({
  head: () => legalHead(PAGE),
  component: LegalNoticePage,
});

/**
 * The Impressum. A German site has to name its provider, its address and a way to reach them, and
 * this one does it in the same voice as the rest of the site: who publishes it, what it is, and
 * what it is not.
 */
function LegalNoticePage() {
  return (
    <LegalPage
      page={PAGE}
      standfirst={
        <p>
          {SITE_NAME} is a personal, editorially curated archive of design posts published on X. It
          is published by one person in Germany — not by a company, and not by X Corp.
        </p>
      }
    >
      <LegalSection title="Information pursuant to § 5 DDG">
        <p>The provider of this website is:</p>
        <OperatorBlock />
        <p>
          Email is the contact channel: it is the fastest way to reach me and the one I can answer
          reliably. Questions about these pages, legal requests and takedown notices all go to the
          same address.
        </p>
      </LegalSection>

      <LegalSection title="Responsible for content pursuant to § 18(2) MStV">
        <p>Responsible for the journalistic and editorial content of this site:</p>
        <OperatorBlock />
      </LegalSection>

      <LegalSection title="What this site is">
        <p>
          {SITE_NAME} is a private editorial project. It shows a hand-picked selection of posts
          about design that their authors published on X, and every card opens the original post.
          The archive is free to read, needs no account, and is not a social network, a marketplace
          or a news service.
        </p>
        <p>
          No goods or services are sold on this site. Paid placements are advertising and are
          labelled <span className="text-foreground">Ad</span> before the click; a sponsorship
          enquiry goes to the same inbox as everything else.
        </p>
        <p>
          {SITE_NAME} is independent and not affiliated with X Corp. The posts it shows stay on X,
          where their authors published them.
        </p>
      </LegalSection>

      <LegalSection title="Editorial responsibility">
        <p>
          Every post is added by hand: the link, the category, the style tags. The archive is an
          opinion about what is worth looking at, not an index of everything published on X. Each
          card credits its author and links to the original post.
        </p>
        <p>
          The name {SITE_NAME}, the design of the site, its own texts and the curation are mine. The
          posts, pictures and clips belong to their authors — see the{" "}
          <a href="/copyright" className={LINK}>
            copyright policy
          </a>
          .
        </p>
      </LegalSection>

      <LegalSection title="Liability for content">
        <p>
          As a service provider I am responsible for my own content on these pages in accordance
          with general law. I am not obliged to monitor transmitted or stored third-party
          information, or to investigate circumstances that indicate unlawful activity.
        </p>
        <p>
          Obligations to remove or block the use of information under general law remain unaffected.
          If you believe something on this site is unlawful, write to <Mail /> and it will be looked
          at.
        </p>
      </LegalSection>

      <LegalSection title="Liability for links">
        <p>
          This site links to other websites — the posts on X, the sponsors' sites, the publisher's
          profiles. I have no influence over their content and cannot accept liability for it. The
          provider or operator of a linked site is always responsible for its own content.
        </p>
        <p>
          Links were checked for unlawful content when they were added. No unlawful content was
          apparent at that time. If a linked page becomes unlawful, I will remove the link as soon
          as I learn of it.
        </p>
      </LegalSection>

      <LegalSection title="Copyright">
        <p>
          The site's own design, code and texts are protected by copyright. The posts and media in
          the archive belong to their authors. What that means for you, and how credit and removal
          work, is set out in the{" "}
          <a href="/copyright" className={LINK}>
            copyright policy
          </a>{" "}
          and the{" "}
          <a href="/takedown" className={LINK}>
            takedown policy
          </a>
          .
        </p>
      </LegalSection>

      <LegalSection title="Consumer dispute resolution">
        <p>
          I am neither obliged nor willing to take part in dispute resolution proceedings before a
          consumer arbitration board (Verbraucherschlichtungsstelle) within the meaning of § 36
          VSBG. Nothing on this page limits your statutory rights.
        </p>
      </LegalSection>

      <LegalSection title="Contact">
        <p>
          For anything to do with this site — a correction, a question about these pages, a
          sponsorship, a legal request — write to <Mail />. For removing a post from the archive,
          the{" "}
          <a href="/takedown" className={LINK}>
            takedown policy
          </a>{" "}
          says exactly what to send.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
