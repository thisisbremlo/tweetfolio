import type { ReactNode } from "react";

import {
  LEGAL_PAGES,
  LEGAL_UPDATED,
  LEGAL_UPDATED_LABEL,
  type LegalPageLink,
  OPERATOR,
} from "@/lib/legal";
import { SITE_NAME } from "@/lib/seo";

/* The same link style the facts page uses: these are legal sheets, not cards, so there is no
 * hovered parent for the site's .link-ink rule to key on. */
export const LINK =
  "text-foreground underline decoration-foreground decoration-dotted decoration-[1.5px] underline-offset-[3px] transition-colors hover:text-[color:var(--link-hover)] hover:decoration-current focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-hidden";

/** A link that leaves the site, in the policy's running text. */
export function Ext({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className={LINK}>
      {children}
    </a>
  );
}

/** The one inbox, as a link. A policy that says "email me" and offers no address is a dead end. */
export function Mail({ address = OPERATOR.email }: { address?: string }) {
  return (
    <a href={`mailto:${address}`} className={LINK}>
      {address}
    </a>
  );
}

/** The operator's postal address, in the shape § 5 DDG asks for: name, street, town, country. */
export function OperatorBlock() {
  return (
    <address className="not-italic">
      <span className="text-foreground">{OPERATOR.name}</span>
      <br />
      {OPERATOR.street}
      <br />
      {OPERATOR.city}
      <br />
      {OPERATOR.country}
      <br />
      <Mail />
    </address>
  );
}

export function LegalSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-10">
      <h2 className="text-lg font-medium text-foreground">{title}</h2>
      <div className="mt-4 space-y-4">{children}</div>
    </section>
  );
}

/** A sub-heading inside a section, for the provider blocks of the privacy policy. */
export function Sub({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="pt-2">
      <h3 className="font-medium text-foreground">{title}</h3>
      <div className="mt-1.5 space-y-4">{children}</div>
    </div>
  );
}

/** A short list: the acceptable uses, the rights, the things to send with a takedown request. */
export function Bullets({ children }: { children: ReactNode }) {
  return <ul className="list-disc space-y-1.5 pl-5 marker:text-muted-foreground/70">{children}</ul>;
}

/**
 * The chrome of a legal page: back to the archive, the page's own heading, the review date, and —
 * at the foot — the other policies, because a reader who lands here from a search is one click
 * from the rest. The page object carries the path, so a heading can never name the wrong address
 * and a page can never list itself as another one.
 */
export function LegalPage({
  page,
  standfirst,
  children,
}: {
  page: LegalPageLink;
  standfirst?: ReactNode;
  children: ReactNode;
}) {
  const others = LEGAL_PAGES.filter((each) => each.path !== page.path);

  return (
    <div className="min-h-screen bg-background text-[15px] text-muted-foreground">
      <div className="mx-auto w-full max-w-[720px] px-4 py-12 sm:py-16">
        <header>
          {/* The way home, above the title and impossible to miss: a policy page is a detour, and
              the reader should not have to scroll to the end or use the browser's back button. */}
          <p data-markdown="skip">
            <a
              href="/"
              className="inline-flex items-center gap-1.5 rounded-md bg-muted px-2.5 py-1 text-xs font-bold text-foreground transition hover:bg-foreground/12 focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-hidden"
            >
              ← Back to the archive
            </a>
          </p>
        </header>

        <main>
          <h1 className="mt-8 text-2xl leading-tight font-medium text-foreground">{page.label}</h1>
          <p className="mt-1 text-sm">
            {SITE_NAME} · last updated <time dateTime={LEGAL_UPDATED}>{LEGAL_UPDATED_LABEL}</time>
          </p>

          {standfirst ? (
            <div className="mt-6 space-y-4 text-[17px] leading-relaxed">{standfirst}</div>
          ) : null}

          <div className="text-[17px] leading-relaxed">{children}</div>
        </main>

        {/* A way home and a list of the other pages: navigation a reader of the page uses, and
            repeated in the text above for a machine. */}
        <footer className="mt-14 border-t border-border/70 pt-5 text-sm" data-markdown="skip">
          <nav aria-label="Other legal pages">
            <p className="text-foreground">The other pages</p>
            <ul className="mt-2 space-y-1.5">
              {others.map((other) => (
                <li key={other.path}>
                  <a href={other.path} className={LINK}>
                    {other.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
          <p className="mt-5">
            Questions about anything on this page: <Mail />
          </p>
        </footer>
      </div>
    </div>
  );
}
