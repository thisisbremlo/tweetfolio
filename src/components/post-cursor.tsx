import type { PostHint } from "@/hooks/use-post-hint";

/**
 * The follower itself: "Open X post" in the same clothes as the site's solid buttons — one
 * rounded chip, the foreground colour and its ground — floating just up and left of the pointer.
 * It fades and settles in on entering a card and out again on leaving, and never takes a click.
 */
export function PostCursorHint({ hint }: { hint: PostHint }) {
  return (
    <span
      ref={hint.ref}
      aria-hidden
      data-visible="false"
      className="group pointer-events-none fixed top-0 left-0 z-50 hidden select-none [@media(pointer:fine)]:block"
    >
      <span className="absolute right-2.5 bottom-2.5 origin-bottom-right rounded-md bg-foreground px-2.5 py-1 text-xs font-bold whitespace-nowrap text-background shadow-[var(--shadow-card)] transition-[opacity,transform] duration-200 ease-out group-data-[visible=false]:scale-90 group-data-[visible=false]:opacity-0 motion-reduce:transition-none">
        Open X post
      </span>
    </span>
  );
}
