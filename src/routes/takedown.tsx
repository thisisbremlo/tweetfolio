import { createFileRoute } from "@tanstack/react-router";

import { Bullets, LegalPage, LegalSection, LINK, Mail } from "@/components/legal-page";
import { legalHead, legalPage } from "@/lib/legal";
import { SITE_NAME } from "@/lib/seo";

const PAGE = legalPage("/takedown");

export const Route = createFileRoute("/takedown")({
  head: () => legalHead(PAGE),
  component: TakedownPage,
});

/**
 * The removal route, written so that asking is easier than arguing: what to send, where it goes,
 * and how long it takes. A takedown page that hides its email address is a page that does not want
 * to be used.
 */
function TakedownPage() {
  return (
    <LegalPage
      page={PAGE}
      standfirst={
        <p>
          If a post of yours is in the archive and you would rather it weren't, say so and it goes.
          No form, no fee and no argument — one email is enough.
        </p>
      }
    >
      <LegalSection title="The short version">
        <Bullets>
          <li>
            Email <Mail /> with the subject line “Takedown”.
          </li>
          <li>Send the link to the card, or to the post on X, or just your handle.</li>
          <li>
            The card is removed, usually within 72 hours and always within seven days of the
            request.
          </li>
          <li>
            The hosted copy of the media is deleted from the repository, and the delivery network is
            asked to drop its cached version.
          </li>
          <li>You get a confirmation. You do not have to explain why.</li>
        </Bullets>
      </LegalSection>

      <LegalSection title="Who can ask">
        <p>
          The author of the post, someone acting for them — an agency, an employer, an estate — or
          the holder of the rights in the picture, clip or design the post shows. If you are not
          sure whether you count, write anyway and say what your connection is; the answer will be a
          removal or a clear explanation, not silence.
        </p>
      </LegalSection>

      <LegalSection title="What to include">
        <p>Nothing here is mandatory except a way to find the post. The rest makes it faster:</p>
        <Bullets>
          <li>
            The link to the card on {SITE_NAME}, the link to the post on X, or the author handle —
            any one of them is enough to find every card by that author.
          </li>
          <li>The original address of the post, if you have it.</li>
          <li>
            What you own: the post's text, a picture, a clip, the design work it shows, or all of
            it.
          </li>
          <li>
            The name the removal should be recorded under, if it differs from the account you write
            from.
          </li>
          <li>
            Any proof you already have — a post from the account, a link to the original upload, a
            commission contract. It is optional.
          </li>
        </Bullets>
      </LegalSection>

      <LegalSection title="Where it goes">
        <p>
          One inbox: <Mail />, subject “Takedown”. It is read by one person, not by a ticket system,
          so a reply comes from a human and may take a day or two outside working hours. If you do
          not hear back within seven days, write again — a message can land in spam.
        </p>
      </LegalSection>

      <LegalSection title="What happens next">
        <p>
          The post is checked against the archive, and the card is removed. The files under the
          author's and post's folder in the public repository are deleted in the same commit, so the
          media is gone from the repository, and the delivery network is asked to drop its cached
          copy at the same address. The removal survives the next refresh of the archive: the post
          is taken out of the database the archive reads, so it does not come back on its own.
        </p>
        <p>
          You get a confirmation once it is done, naming what was removed. If part of the request
          cannot be met — for example, a cache somewhere still holds an old copy — the reply says so
          plainly instead of claiming a clean removal.
        </p>
      </LegalSection>

      <LegalSection title="All posts by one author">
        <p>
          Say “all of them” and every card by that author is removed, along with the author's media
          folder. That choice is remembered: posts by that author are not added again, and a
          suggestion of one is declined. You can ask for the archive to show your work again at any
          time.
        </p>
      </LegalSection>

      <LegalSection title="If you want it back">
        <p>
          Removal is permanent unless you ask otherwise. Write from the same account, or name the
          card, and it can return if the post still exists on X. Nothing is kept “just in case”
          while it is removed.
        </p>
      </LegalSection>

      <LegalSection title="If the claim is not about your work">
        <p>
          A request about a post that is not yours, or about a sponsor's site, is answered rather
          than acted on: the card stays, and the reply explains who to contact. Requests about the
          post on X itself belong to X's own reporting process — removing the card here does not
          touch the post there, and the other way round.
        </p>
        <p>
          A claim someone knows to be false, or repeated claims about work that is not theirs, can
          be refused. Takedown correspondence is kept so that a repeat claim is recognisable, and it
          is not used for anything else.
        </p>
      </LegalSection>

      <LegalSection title="This is not a legal process">
        <p>
          This policy is how {SITE_NAME} handles removal requests; it is not a substitute for your
          statutory rights, and it does not require you to waive any of them. If a request needs a
          formal legal route, say so in the email and the formal notice is handled the same way.
        </p>
      </LegalSection>

      <LegalSection title="Related pages">
        <p>
          Why the media is hosted at all is explained in the{" "}
          <a href="/copyright" className={LINK}>
            copyright policy
          </a>
          . What the site processes when you submit a link or send an email is in the{" "}
          <a href="/privacy" className={LINK}>
            privacy policy
          </a>
          .
        </p>
      </LegalSection>

      <LegalSection title="Contact">
        <p>
          <Mail /> — subject “Takedown”. For anything else about the archive, the same address
          works.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
