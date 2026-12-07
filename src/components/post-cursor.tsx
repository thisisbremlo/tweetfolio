import type { PostHint } from "@/hooks/use-post-hint";

/**
 * The follower itself: "Open X post" in the same clothes as the site's solid buttons — one
 * rounded chip, the foreground colour and its ground — floating just up and left of the pointer.
 *
 * Three spans for three jobs. The outer one is where the pointer position is written (see
 * usePostHint). The middle one carries the pop: it grows out of its bottom-right corner, the one
 * nearest the pointer, with an overshoot on enter and a faster collapse on leave. The chip is
 * what wiggles while the pointer moves. Nothing here takes a click.
 *
 * The chip is liquid glass: the picture behind it is dimmed, blurred and saturated, and a smoked
 * pane sits on top with a lit top edge and a soft shadow. No outline, and no colour of its own
 * to fight the picture — the dimming is what keeps the white letters readable over everything
 * from a white photo to a black one. (A straight difference blend was the first try, but its
 * inverse of a mid-grey picture is that same grey, so the label vanished on half the wall.)
 */
export function PostCursorHint({ hint }: { hint: PostHint }) {
  return (
    <span
      ref={hint.ref}
      aria-hidden
      data-markdown="skip"
      data-visible="false"
      className="pointer-events-none fixed top-0 left-0 z-50 hidden select-none [@media(pointer:fine)]:block"
    >
      <span className="post-hint absolute right-2.5 bottom-2.5">
        <span
          ref={hint.chipRef}
          className="post-hint-chip block rounded-md px-2.5 py-1 text-xs font-bold whitespace-nowrap"
        >
          Open X post
        </span>
      </span>
    </span>
  );
}
