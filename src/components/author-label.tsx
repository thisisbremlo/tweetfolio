/**
 * The author's name, with the handle it filters by.
 *
 * On a phone there is no hover, so both are on show: the name, and under it the handle in smaller
 * muted ink. The handle is the answer to "what will this button narrow the wall to?", and a phone
 * reader should not have to tap to find out.
 *
 * From the small breakpoint up there is room for one line, and the handle becomes the swap: the
 * name drifts up and fades, the handle rises into its place, in a fifth of a second. Keyboard focus
 * gets the same swap, because the same question is asked with a Tab as with a pointer.
 *
 * The two layers sit in one grid cell — one row on a wide screen, two rows on a phone — rather than
 * one over the other. An absolutely placed handle is clipped to the width of the name, and a short
 * name with a long handle lost the end of the handle; a shared cell is as wide as the wider of the
 * two, and only the row around it can cut them.
 *
 * The transition names `translate`, not `transform`: Tailwind v4 writes a translate utility to the
 * `translate` property, so a `transform` transition leaves the movement to jump while the fade
 * runs. Checked in a browser, not assumed.
 *
 * The handle is hidden from a screen reader: the button's own label already carries the name, and
 * reading both would say the same thing twice.
 */
export function AuthorLabel({
  name,
  handle,
  className = "",
}: {
  name: string;
  handle: string;
  className?: string;
}) {
  return (
    <span className={`grid min-w-0 overflow-hidden ${className}`}>
      <span className="col-start-1 row-start-1 block truncate transition-[translate,opacity] duration-200 ease-out sm:group-hover/author:-translate-y-1.5 sm:group-hover/author:opacity-0 sm:group-focus-visible/author:-translate-y-1.5 sm:group-focus-visible/author:opacity-0 motion-reduce:transition-none">
        {name}
      </span>
      {handle ? (
        <span
          aria-hidden="true"
          className="pointer-events-none col-start-1 row-start-2 block truncate text-[0.82em] text-muted-foreground transition-[translate,opacity] duration-200 ease-out sm:row-start-1 sm:translate-y-1.5 sm:text-[1em] sm:text-inherit sm:opacity-0 sm:group-hover/author:translate-y-0 sm:group-hover/author:opacity-100 sm:group-focus-visible/author:translate-y-0 sm:group-focus-visible/author:opacity-100 motion-reduce:transition-none"
        >
          @{handle}
        </span>
      ) : null}
    </span>
  );
}
