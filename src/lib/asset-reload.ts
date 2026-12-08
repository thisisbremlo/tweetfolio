/**
 * A tab left open across a deploy holds the old page: its markup names the old build's scripts,
 * and those files were deleted with the deploy. Nothing is left to hydrate, so the page keeps the
 * styles it already has and loses every control — hover still works, nothing else does — which
 * reads as a broken site rather than as an old tab.
 *
 * This listener catches that case while it happens. A same-origin script that fails to load
 * reloads the tab once, and the reload fetches the current HTML, whose scripts exist. The guard is
 * the URL that failed, remembered for the tab: if the same script fails again the page has already
 * reloaded for it and is left alone, so a script that is really gone cannot spin the tab.
 *
 * Inline and before the module scripts, because a script that fails to load never runs and cannot
 * report itself. A failed load only fires an `error` event on the element, which does not bubble,
 * so the listener has to be in the capture phase on `window`.
 */
export const ASSET_RELOAD_SCRIPT = `(function () {
  var KEY = "tweetfolio:failed-script";
  window.addEventListener(
    "error",
    function (event) {
      var element = event.target;
      if (!element || element.tagName !== "SCRIPT" || !element.src) return;
      if (element.src.indexOf(location.origin + "/") !== 0) return;
      try {
        if (sessionStorage.getItem(KEY) === element.src) return;
        sessionStorage.setItem(KEY, element.src);
      } catch (error) {
        return;
      }
      location.reload();
    },
    true,
  );
})();`;
