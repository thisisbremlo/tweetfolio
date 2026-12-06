import { useEffect, useRef, useState } from "react";

/**
 * Every picture and clip on the site is rendered through these, so a slow file never shows
 * as an empty box: the element carries the skeleton sweep until it paints, then drops it.
 *
 * The class rides the media element itself rather than a wrapper around it. A wrapper would
 * have to reproduce the layout each caller already wrote (absolute fills, fixed sizes,
 * aspect ratios), and one missed case would shift the page. A background on the element
 * cannot: the box is the media's own box, and the image paints over it once it arrives.
 */

const withSkeleton = (className: string | undefined, ready: boolean) =>
  ready ? className : `${className ?? ""} is-loading`.trim();

export function Img({ className, onLoad, onError, ...rest }: React.ComponentProps<"img">) {
  const ref = useRef<HTMLImageElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    // A cached file can finish before React hydrates, and then the load event never comes.
    const el = ref.current;
    if (el?.complete && el.naturalWidth > 0) setReady(true);
  }, []);

  return (
    <img
      {...rest}
      ref={ref}
      className={withSkeleton(className, ready)}
      onLoad={(event) => {
        setReady(true);
        onLoad?.(event);
      }}
      /* A file that never arrives stops pretending to: no shimmer over a dead image. */
      onError={(event) => {
        setReady(true);
        onError?.(event);
      }}
    />
  );
}

export function Video({
  className,
  onLoadedData,
  onError,
  poster,
  ref: forwardedRef,
  ...rest
}: React.ComponentProps<"video">) {
  const ref = useRef<HTMLVideoElement>(null);
  /* A poster is already a placeholder, and with preload="none" the clip may not report
   * loadeddata for a long while. No poster means nothing stands in for the frame. */
  const [ready, setReady] = useState(Boolean(poster));

  useEffect(() => {
    // readyState 2 is HAVE_CURRENT_DATA: the first frame exists and can be painted.
    if ((ref.current?.readyState ?? 0) >= 2) setReady(true);
  }, []);

  return (
    <video
      {...rest}
      poster={poster}
      ref={(node) => {
        ref.current = node;
        if (typeof forwardedRef === "function") forwardedRef(node);
        else if (forwardedRef) forwardedRef.current = node;
      }}
      className={withSkeleton(className, ready)}
      onLoadedData={(event) => {
        setReady(true);
        onLoadedData?.(event);
      }}
      onError={(event) => {
        setReady(true);
        onError?.(event);
      }}
    />
  );
}
