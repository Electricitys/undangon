import { stripForInlineScript } from "../inline-script";
import {
  DIALOG_OPEN_ATTR,
  LOADER_ARMED_ATTR,
  LOADER_ATTR,
  LOADER_OPTS_ATTR,
  LOADER_STATE_ATTR,
  LOADER_BOUNDS,
  LOADER_DEFAULTS,
  type LoaderOpts,
} from "./vocabulary";

/**
 * The loading-screen runtime — one function, serialized into the published page.
 *
 * ## What it is *not* responsible for
 *
 * It does not hide anything. The overlay is opaque markup that paints because it
 * exists, and `loader-css.ts` reveals the page on a timer with no script at all.
 * This runtime's only job is to make that reveal happen **sooner, and at the
 * right moment** — which is why every failure mode here is "the splash lasts
 * longer than intended", never "the page is blank".
 *
 * Its first act is to disarm the CSS failsafe, which is also the handshake: from
 * that moment the page has a live script and the script owns dismissal.
 *
 * ## What "loaded" means, and why fonts are in it
 *
 * `window.load` (every image and subresource) **and** `document.fonts.ready`.
 * Fonts matter more here than they would elsewhere: a designer's faces come from
 * the jsDelivr fontsource CDN with `font-display: swap` and **no preload**,
 * injected as `@font-face` text inside the page's single inline `<style>` by the
 * `getCss` patch in `font-picker/grapesjs-plugin.ts`. Lifting the splash without
 * waiting for them means lifting it directly onto a visible reflow — the exact
 * ugliness a splash is bought to hide.
 *
 * Clamped on both sides. `min` stops a warm cache producing a 40ms flash of
 * something that reads as a glitch; `timeout` means a CDN that never answers
 * costs a guest a few seconds rather than the whole invitation.
 *
 * ## Same serialization rules as the animation runtime
 *
 * `String(fn)` freezes the source text, so it cannot import and every identifier
 * it closes over would be `undefined`. Constants come in as an argument.
 * Written with `var`, indexed loops and no spread, iteration or optional
 * chaining — downlevelling any of those emits helpers that live outside the
 * function body and are lost in serialization. **No regex literals**, because
 * `stripForInlineScript` would read `/` as the start of a comment.
 *
 * Element lookup is by attribute, never by id: `withUniqueIds` rewrites
 * duplicate ids in the rendered string *after* this text is frozen.
 */

export type LoaderRuntimeConfig = {
  attr: string;
  optsAttr: string;
  stateAttr: string;
  armedAttr: string;
  openAttr: string;
  defaults: LoaderOpts;
  bounds: Record<keyof LoaderOpts, [number, number]>;
};

export const loaderRuntimeConfig = (): LoaderRuntimeConfig => ({
  attr: LOADER_ATTR,
  optsAttr: LOADER_OPTS_ATTR,
  stateAttr: LOADER_STATE_ATTR,
  armedAttr: LOADER_ARMED_ATTR,
  openAttr: DIALOG_OPEN_ATTR,
  defaults: LOADER_DEFAULTS,
  bounds: LOADER_BOUNDS,
});

/*
 * `var` and `any` are deliberate below, not oversights — the same reason
 * `animation/runtime.ts` says so at its own boundary. This function is
 * serialized with `String(fn)`, so anything the compiler downlevels into a
 * helper (`let` in a loop closure, spread, iteration) would emit that helper
 * outside the function body, where serialization cannot reach it.
 */
/* eslint-disable @typescript-eslint/no-explicit-any, no-var */

export function srgLoaderRuntime(doc: any, config: LoaderRuntimeConfig) {
  var win = doc.defaultView || window;
  if (!win) return;

  /* ------------------------------------------------------------------ *
   * Options
   * ------------------------------------------------------------------ */

  function clampOne(key: string, raw: any) {
    var bound = (config.bounds as any)[key];
    var fallback = (config.defaults as any)[key];
    var parsed = Math.round(Number(raw));
    if (!isFinite(parsed)) return fallback;
    if (parsed < bound[0]) return bound[0];
    if (parsed > bound[1]) return bound[1];
    return parsed;
  }

  function readOpts(el: any) {
    var out = {
      min: config.defaults.min,
      fade: config.defaults.fade,
      timeout: config.defaults.timeout,
    };
    var encoded = el.getAttribute(config.optsAttr);
    if (!encoded) return out;

    var pairs = encoded.split(",");
    for (var i = 0; i < pairs.length; i++) {
      var pair = pairs[i].split(":");
      var key = pair[0] ? pair[0].replace(" ", "") : "";
      // A truncated pair means *not specified*, not zero: `Number("")` is `0`,
      // which is finite and inside the bounds. Mirrors `decodeLoaderOpts`.
      var raw = pair[1] ? pair[1].replace(" ", "") : "";
      if (!raw) continue;
      if (key === "min" || key === "fade" || key === "timeout") {
        (out as any)[key] = clampOne(key, raw);
      }
    }
    return out;
  }

  /* ------------------------------------------------------------------ *
   * Dismiss
   * ------------------------------------------------------------------ */

  var startedAt = win.Date ? new win.Date().getTime() : 0;
  var dismissed = false;

  function elapsed() {
    return win.Date ? new win.Date().getTime() - startedAt : 0;
  }

  /**
   * Queries the DOM fresh every time rather than closing over a node list.
   *
   * That is what lets the emergency ceiling below work even if the setup path
   * never ran: whatever is in the document when this fires gets dismissed.
   */
  function dismiss() {
    if (dismissed) return;
    dismissed = true;

    var found = doc.querySelectorAll("[" + config.attr + "]");
    for (var i = 0; i < found.length; i++) {
      found[i].setAttribute(config.stateAttr, "done");
      /*
       * Closing the cover contract. The animation runtime gates every `load`
       * trigger behind `.srg-dialog[data-open="true"]` and watches this exact
       * attribute with a `MutationObserver`, so writing it is what releases the
       * page's entrances — they play as the splash fades rather than burning
       * unseen behind it. Nothing here knows about animation; it just keeps its
       * side of a contract the cover block already defines.
       *
       * It is also why `dismiss` must be unconditionally reachable: an entrance
       * held `pending` is *invisible*, so a splash that never dismisses does not
       * merely linger — it takes the animated content down with it.
       */
      found[i].setAttribute(config.openAttr, "false");
    }
  }

  /**
   * The ceiling that does not depend on anything else having worked.
   *
   * Scheduled before the document is even parsed, at the largest `timeout` any
   * overlay is allowed to configure — so it can never fire before a legitimate
   * per-overlay timeout, and it still fires if the setup below never runs at
   * all. The CSS failsafe sits above *this*, insuring the case where no script
   * runs whatsoever.
   */
  win.setTimeout(dismiss, config.bounds.timeout[1]);

  /* ------------------------------------------------------------------ *
   * Setup — deferred until there is markup to find
   * ------------------------------------------------------------------ */

  /**
   * **The script runs before the markup it governs**, so querying at execution
   * time finds nothing. The animation runtime solves the same problem with a
   * `MutationObserver`, because it has to stamp elements *as they are parsed* or
   * they would be seen before being hidden.
   *
   * Nothing here needs to be that eager: the overlay hides the page by existing,
   * not by being stamped, so waiting for the document costs only a little of the
   * CSS failsafe's very long fuse. Deferring is both simpler and stricter — the
   * first version queried immediately, found zero elements, returned early, and
   * left every `load` animation gated behind a splash that was never dismissed.
   */
  function setup() {
    var els = doc.querySelectorAll("[" + config.attr + "]");
    if (!els.length) return;

    var overlays: any[] = [];
    var floor = 0;
    var slowest = 0;

    for (var n = 0; n < els.length; n++) {
      var el = els[n];
      var opts = readOpts(el);
      // Hands the CSS failsafe over to us.
      el.setAttribute(config.armedAttr, "");
      el.style.setProperty("--srg-loader-fade", opts.fade + "ms");
      overlays.push({ el: el, opts: opts });
      if (opts.min > floor) floor = opts.min;
      if (opts.timeout > slowest) slowest = opts.timeout;
    }

    // The configured ceiling, at or below the emergency one above.
    win.setTimeout(dismiss, slowest);

    /** Dismiss, but never before `min` has passed. */
    function dismissWhenAllowed() {
      if (dismissed) return;
      var waited = elapsed();
      if (waited >= floor) dismiss();
      else win.setTimeout(dismiss, floor - waited);
    }

    var pending = 2;
    function settle() {
      pending--;
      if (pending <= 0) dismissWhenAllowed();
    }

    // `load` may already have fired on a warm cache, and a missed event would
    // mean waiting out the timeout on every single visit.
    if (doc.readyState === "complete") settle();
    else win.addEventListener("load", settle);

    /*
     * Fonts. `document.fonts` is absent in older WebViews and
     * `document.fonts.ready` can reject, so both are treated as "nothing to wait
     * for" rather than as a reason to hold the splash — a font that cannot be
     * waited on is not a font worth trapping a guest for.
     */
    var fonts = doc.fonts;
    if (fonts && fonts.ready && fonts.ready.then) fonts.ready.then(settle, settle);
    else settle();
  }

  if (doc.readyState === "loading") {
    doc.addEventListener("DOMContentLoaded", setup);
  } else {
    setup();
  }
}

/**
 * The `<script>` tag for a published page.
 *
 * `</` is escaped because the serialized function is placed inside a `<script>`
 * element: an unescaped `</script>` anywhere in the source would close the
 * element early and dump the rest of the runtime onto the page as text.
 */
export const loaderScript = (): string => {
  const body =
    "(" +
    stripForInlineScript(String(srgLoaderRuntime)) +
    ")(document," +
    JSON.stringify(loaderRuntimeConfig()) +
    ")";
  return "<script>" + body.replace(/<\//g, "<\\/") + "</script>";
};
