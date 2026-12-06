import { createFileRoute } from "@tanstack/react-router";

import { Bullets, LegalPage, LegalSection, LINK, Mail } from "@/components/legal-page";
import { legalHead, legalPage } from "@/lib/legal";
import { SITE_NAME } from "@/lib/seo";

const PAGE = legalPage("/copyright");

export const Route = createFileRoute("/copyright")({
  head: () => legalHead(PAGE),
  component: CopyrightPage,
});

/**
 * Who owns what. The archive shows other people's work on purpose, so this page is the one that
 * has to be precise: the authors keep everything, the site claims only its own design and
 * curation, and a hosted preview is explained rather than dressed up as a licence.
 */
function CopyrightPage() {
  return (
    <LegalPage
      page={PAGE}
      standfirst={
        <p>
          The archive shows other people's work. This page says who owns what, what {SITE_NAME}{" "}
          claims and what it does not, and what you may do with what you find here.
        </p>
      }
    >
      <LegalSection title="The posts belong to their authors">
        <p>
          Every post in the archive — its text, its pictures, its clips, the design work it shows —
          belongs to the person who made it. {SITE_NAME} claims no ownership of it and offers no
          licence to it. Each card names its author and links to the post where it was published,
          and the author's rights are unaffected by it being shown here.
        </p>
        <p>
          Nothing on this site is endorsed by an author unless they say so. Being in the archive is
          the curator's choice, not a partnership.
        </p>
      </LegalSection>

      <LegalSection title="Why a copy of the media is hosted">
        <p>
          A card's picture or clip is kept as a copy in the archive's public repository and served
          through jsDelivr, instead of being loaded from X every time. The reason is practical: a
          post can be deleted, and the link to its media can stop working. The copy keeps a card
          whole, and it is what makes the archive usable without asking a third party for every
          card.
        </p>
        <p>
          The copy is a preview, not a re-publication: where the image service answers, pictures are
          reduced to a maximum width of 1600 pixels and re-encoded as WebP; otherwise the original
          large variant is kept. Clips are kept as they were published, the post's text is not
          mirrored beyond the title, and the card always opens the original post. If you are the
          author and would rather not have the copy, the{" "}
          <a href="/takedown" className={LINK}>
            takedown policy
          </a>{" "}
          removes it.
        </p>
      </LegalSection>

      <LegalSection title="What the site itself owns">
        <p>
          © 2026 Benjamin Michael Bremer. The name {SITE_NAME}, the design and layout of the site,
          its code, its own texts, and the selection and arrangement of the archive are protected by
          copyright. All rights reserved.
        </p>
        <p>
          The source code is public in the repository so anyone can check how the archive works. It
          is published for that purpose alone: the repository carries an all-rights-reserved
          licence, which permits reading and verifying the code and nothing else — no reuse, no
          redistribution and no deployment. Public does not mean open source.
        </p>
      </LegalSection>

      <LegalSection title="What you may do">
        <Bullets>
          <li>Read the archive, on any device, for as long as you like.</li>
          <li>Share the address of the site, a card's link, or your own shelf link.</li>
          <li>
            Quote a sentence or two of the site's own text with a link back and a credit to{" "}
            {SITE_NAME}.
          </li>
          <li>
            Share an author's post the way you would share it on X — by linking to it, where the
            author published it.
          </li>
        </Bullets>
      </LegalSection>

      <LegalSection title="What you may not do">
        <Bullets>
          <li>
            Copy or rehost the archive, or a substantial part of it, as your own collection or
            product.
          </li>
          <li>
            Remove or hide the credit to an author, or present a post as if it were the site's own
            work.
          </li>
          <li>Frame or white-label the site, or serve it under another name or address.</li>
          <li>
            Collect the cards or their media systematically, for a dataset, a mirror or a model,
            without asking first.
          </li>
        </Bullets>
        <p>
          These limits are about the site and the archive as a whole. They do not narrow any right
          you have under copyright law — quotation, news reporting and the like — and they do not
          give {SITE_NAME} rights over an author's work.
        </p>
      </LegalSection>

      <LegalSection title="Names and marks">
        <p>
          X and the X logo, the names and logos of sponsors, and the names and handles of authors
          belong to their owners. They appear here to identify a post, credit an author or label an
          advertisement — not as a claim of any kind. {SITE_NAME} is independent and not affiliated
          with X Corp.
        </p>
      </LegalSection>

      <LegalSection title="If a credit is wrong">
        <p>
          A handle changes, an account is renamed, or a post is a repost and the credit points at
          the wrong person. Write to <Mail /> with the card's link and the correct attribution, and
          it will be fixed. A wrong credit is treated as a bug, not as a debate.
        </p>
      </LegalSection>

      <LegalSection title="Removal">
        <p>
          An author — or a rights holder acting for them — can have a card removed at any time,
          without giving a reason. The{" "}
          <a href="/takedown" className={LINK}>
            takedown policy
          </a>{" "}
          says what to send and what happens next. Removal is free and permanent unless you ask for
          the card back.
        </p>
      </LegalSection>

      <LegalSection title="No warranty about rights">
        <p>
          {SITE_NAME} credits posts carefully, but it cannot verify the rights status of every post
          on X — a repost, a commissioned piece or a collaboration can make ownership unclear. If
          something is credited wrongly or should not be here, say so and it will be corrected or
          removed.
        </p>
      </LegalSection>

      <LegalSection title="Contact">
        <p>
          Copyright questions, corrections and takedown requests all go to <Mail />. Writing from
          the account that published the post is the fastest proof there is.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
