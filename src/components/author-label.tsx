/**
 * The author's name, which becomes the handle when the pointer is on it.
 *
 * The name is what a reader reads; the handle is what the button around it filters the wall by.
 * Showing the handle only on hover keeps the captions calm and still says exactly which account a
 * click narrows the wall to. The two share one line: the name drifts up and fades, the handle rises
 * into its place, in a fifth of a second. Keyboard focus gets the same swap, because the same
 * question — which account is this? — is asked with a Tab as with a pointer.
 *
 * The transition names `translate`, not `transform`: Tailwind v4 writes a translate utility to the
 * `translate` property, so a `transform` transition leaves the movement to jump while the fade
 * runs. Checked in a browser, not assumed.
 *
 * The handle is hidden from a screen reader: the button's own label already carries the name, and
 * reading both would say the same thing twice.
 *
 * Both layers sit in one grid cell rather than one over the other. An absolutely placed handle is
 * clipped to the width of the name — a short name and a long handle lost the end of the handle —
 * while a shared cell is as wide as the wider of the two, and only the row around it can cut them.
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
      <span className="col-start-1 row-start-1 block truncate transition-[translate,opacity] duration-200 ease-out group-hover/author:-translate-y-1.5 group-hover/author:opacity-0 group-focus-visible/author:-translate-y-1.5 group-focus-visible/author:opacity-0 motion-reduce:transition-none">
        {name}
      </span>
      {handle ? (
        <span
          aria-hidden="true"
          className="pointer-events-none col-start-1 row-start-1 block translate-y-1.5 truncate opacity-0 transition-[translate,opacity] duration-200 ease-out group-hover/author:translate-y-0 group-hover/author:opacity-100 group-focus-visible/author:translate-y-0 group-focus-visible/author:opacity-100 motion-reduce:transition-none"
        >
          @{handle}
        </span>
      ) : null}
    </span>
  );
}
