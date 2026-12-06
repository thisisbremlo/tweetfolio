import type { CSSProperties } from "react";

import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

/* § 6 MStV and § 5a UWG: a paid placement has to be recognisable as advertising wherever it
 * appears, and before the click. The site speaks English, so the label does too — "Ad" is the
 * one word no reader can misread as editorial. Same word in every slot: hero tile, intro row,
 * grid card. */
export const AD_LABEL = "Ad";

/* The label says what the placement is; hovering it says why it is there. A one-word label is
 * easy to read past, and a paid placement that explains itself — in the German word the rule uses
 * as well as the site's English — is the safer reading of § 6 MStV. Same note in every slot. */
export const AD_NOTE =
  "Anzeige — sponsored listing. The sponsor paid for this placement; it is advertising, not editorial.";

/** The label itself. On an image it needs its own ground; on a card the tint is enough. The hero
 *  tile takes the right corner: an og:image usually carries the sponsor's wordmark on the left,
 *  and the label should not be read as part of it. Hovering it opens the note, which is the moment
 *  a reader is asking what the word means — before the click the card is asking for.
 *
 *  The label is a tab stop of its own, so the note is not a mouse-only footnote: keyboard and
 *  screen-reader readers reach it where the card is focused, and Enter on the label still follows
 *  the card's link, because the label is a span inside it, not a control of its own. Pass
 *  `focusable={false}` where the label is decoration — inside aria-hidden demos it would be a
 *  focus stop nobody may see. */
export function AdLabel({
  onImage = false,
  corner = "left",
  className = "",
  style,
  focusable = true,
}: {
  onImage?: boolean;
  corner?: "left" | "right";
  className?: string;
  style?: CSSProperties;
  focusable?: boolean;
}) {
  const ground = onImage
    ? `absolute top-1.5 bg-background/90 backdrop-blur ${corner === "right" ? "right-1.5" : "left-1.5"}`
    : "bg-foreground/12";
  return (
    <TooltipProvider delayDuration={120}>
      <Tooltip>
        <TooltipTrigger asChild>
          <span
            className={`shrink-0 cursor-help rounded px-2 py-1 text-[10px] leading-none font-semibold tracking-[0.08em] uppercase text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground focus-visible:ring-2 focus-visible:ring-background ${ground} ${className}`}
            style={style}
            tabIndex={focusable ? 0 : undefined}
          >
            {AD_LABEL}
          </span>
        </TooltipTrigger>
        <TooltipContent>{AD_NOTE}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
