import type { PostHint } from "@/hooks/use-post-hint";

/**
 * The follower itself: "Open X post" in the same clothes as the site's solid buttons — one
 * rounded chip, the foreground colour and its ground — floating just up and left of the pointer.
 *
 * Three spans for three jobs. The outer one is where the pointer position is written (see
 * usePostHint). The middle one carries the pop: it grows out of its bottom-right corner, the one
 * nearest the pointer, with an overshoot on enter and a faster collapse on leave. The chip itself
 * wiggles, so the label feels alive rather than pinned to the cursor. Nothing here takes a click.
 */
export function PostCursorHint({ hint }: { hint: PostHint }) {
  return (
    <span
      ref={hint.ref}
      aria-hidden
      data-visible="false"
      className="pointer-events-none fixed top-0 left-0 z-50 hidden select-none [@media(pointer:fine)]:block"
    >
      <span className="post-hint absolute right-2.5 bottom-2.5">
        <span className="post-hint-chip block rounded-md bg-foreground px-2.5 py-1 text-xs font-bold whitespace-nowrap text-background shadow-[var(--shadow-card)]">
          Open X post
        </span>
      </span>
    </span>
  );
}
