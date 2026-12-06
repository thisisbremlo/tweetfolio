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
export const AD_NOTE = "Anzeige — sponsored listing. The sponsor paid for this placement; it is advertising, not editorial.";

/** The label itself. On an image it needs its own ground; on a card the tint is enough. The hero
 *  tile takes the right corner: an og:image usually carries the sponsor's wordmark on the left,
 *  and the label should not be read as part of it. Hovering it opens the note, which is the moment
 *  a reader is asking what the word means — before the click the card is asking for. */
export function AdLabel({
  onImage = false,
  corner = "left",
  className = "",
  style,
}: {
  onImage?: boolean;
  corner?: "left" | "right";
  className?: string;
  style?: CSSProperties;
}) {
  const ground = onImage
    ? `absolute top-1.5 bg-background/90 backdrop-blur ${corner === "right" ? "right-1.5" : "left-1.5"}`
    : "bg-foreground/12";
  return (
    <TooltipProvider delayDuration={120}>
      <Tooltip>
        <TooltipTrigger asChild>
          <span
            className={`shrink-0 cursor-help rounded px-2 py-1 text-[10px] leading-none font-semibold tracking-[0.08em] uppercase text-foreground ${ground} ${className}`}
            style={style}
          >
            {AD_LABEL}
          </span>
        </TooltipTrigger>
        <TooltipContent>{AD_NOTE}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
