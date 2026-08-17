import { stripForInlineScript } from "../inline-script";
import {
  DIALOG_CLASS,
  DIALOG_OPEN_ATTR,
  LOTTIE_ATTR,
  LOTTIE_DEFAULTS,
  LOTTIE_MAX_PLAYING,
  LOTTIE_MOUNT_ATTR,
  LOTTIE_OPTS_ATTR,
  LOTTIE_OPT_KEYS,
  LOTTIE_POSTER_ATTR,
  LOTTIE_SPEED_BOUNDS,
  LOTTIE_SRC_ATTR,
  LOTTIE_STATE_ATTR,
  type LottieOpts,
} from "./vocabulary";

/**
 * The Lottie runtime — one function, serialized into the published page.
 *
 * ## What it is responsible for, and what it must never do
 *
 * It replaces a still poster with motion. It must never *remove* the still
 * without having drawn something over it: the poster is what a page with no
 * working JavaScript shows, and this is the only script in the product whose
 * feature genuinely cannot work without the network. Every early return below
 * leaves the poster in place, and none of them logs — a guest cannot act on it
 * and a designer would rather have a still illustration than a console message.
 *
 * ## Why the player is fetched lazily, and only once
 *
 * `lottie_light` is ~60 KB gzipped. A page with no Lottie never sees it (this
 * whole script is absent — `collect.ts` returns `null`), and a page with one
 * fetches it when the first block comes within 200 px of the viewport. A single
 * `<script>` serves every instance; concurrent requests are coalesced through
 * `pending`.
 *
 * ## Why `lottie_light` specifically
 *
 * It has no expression evaluator. A Lottie document can carry After Effects
 * expressions as strings, and the full build runs them. `parseLottieUpload`
 * strips them at upload, but a player that could not execute them regardless is
 * the control that does not depend on the parser being perfect.
 *
 * ## The cover gate
 *
 * Nothing plays while a `.srg-dialog[data-open="true"]` is open. This is the same
 * contract the cover block, the loading screen and the animation runtime already
 * share, and it exists here for the reason animation's rule C1 states: an overlay
 * is `fixed inset-0`, so an IntersectionObserver reports the whole page as
 * visible beneath it and a `view`-triggered animation would run its whole course
 * behind a splash.
 *
 * ## Serialization rules, identical to the other two runtimes
 *
 * `String(fn)` freezes the source text, so this cannot import and every
 * identifier it closes over would be `undefined` — constants arrive as an
 * argument. Written with `var`, indexed loops and no spread, iteration or
 * optional chaining, because downlevelling any of those emits helpers outside the
 * function body that serialization cannot reach. **No regex literals**, because
 * `stripForInlineScript` would read `/` as the start of a comment; the test suite
 * parses the stripped output with `new Function` so a mangled runtime fails there
 * rather than on a published page.
 *
 * Element lookup is by attribute, never by id: `withUniqueIds` rewrites duplicate
 * ids in the rendered string *after* this text is frozen.
 */

export type LottieRuntimeConfig = {
  attr: string;
  srcAttr: string;
  optsAttr: string;
  mountAttr: string;
  posterAttr: string;
  stateAttr: string;
  dialogSelector: string;
  openAttr: string;
  /** Same-origin URL of the vendored `lottie_light` build. */
  playerSrc: string;
  defaults: LottieOpts;
  speedBounds: [number, number];
  maxPlaying: number;
  keys: typeof LOTTIE_OPT_KEYS;
};

export const lottieRuntimeConfig = (playerSrc: string): LottieRuntimeConfig => ({
  attr: LOTTIE_ATTR,
  srcAttr: LOTTIE_SRC_ATTR,
  optsAttr: LOTTIE_OPTS_ATTR,
  mountAttr: LOTTIE_MOUNT_ATTR,
  posterAttr: LOTTIE_POSTER_ATTR,
  stateAttr: LOTTIE_STATE_ATTR,
  dialogSelector: "." + DIALOG_CLASS,
  openAttr: DIALOG_OPEN_ATTR,
  playerSrc,
  defaults: LOTTIE_DEFAULTS,
  speedBounds: LOTTIE_SPEED_BOUNDS,
  maxPlaying: LOTTIE_MAX_PLAYING,
  keys: LOTTIE_OPT_KEYS,
});

/*
 * `var` and `any` are deliberate below — see the serialization note above, and
 * the same boundary comment in `animation/runtime.ts` and `loader/runtime.ts`.
 */
/* eslint-disable @typescript-eslint/no-explicit-any, no-var */

export function srgLottieRuntime(doc: any, config: LottieRuntimeConfig) {
  var win = doc.defaultView || window;
  if (!win) return;

  /**
   * How far outside the viewport counts as "coming up", for both the observer
   * and the measured backstop. Warms the player and the JSON a little before a
   * block is reached, so the still is not sitting there for a beat after it
   * arrives.
   */
  var MARGIN_PX = 200;

  /*
   * Reduced motion is answered before anything else, and the answer is to do
   * nothing at all: the poster is already on screen and is a complete rendering
   * of the artwork. This is the one accessibility setting where honouring it also
   * saves the guest the entire player download.
   */
  if (win.matchMedia && win.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  /* ------------------------------------------------------------------ *
   * Options
   * ------------------------------------------------------------------ */

  function readOpts(el: any) {
    var out = {
      loop: config.defaults.loop,
      speed: config.defaults.speed,
      reverse: config.defaults.reverse,
      trigger: config.defaults.trigger,
      fit: config.defaults.fit,
    };
    var encoded = el.getAttribute(config.optsAttr);
    if (!encoded) return out;

    var pairs = encoded.split(",");
    for (var i = 0; i < pairs.length; i++) {
      var pair = pairs[i].split(":");
      var key = pair[0] ? pair[0].trim() : "";
      // A truncated pair means *not specified*, not zero — the same trap the
      // loader's decoder documents.
      var raw = pair[1] ? pair[1].trim() : "";
      if (!key || !raw) continue;

      if (key === config.keys.loop) out.loop = raw !== "0";
      else if (key === config.keys.reverse) out.reverse = raw !== "0";
      else if (key === config.keys.trigger) out.trigger = raw === "load" ? "load" : "view";
      else if (key === config.keys.fit) out.fit = raw === "cover" ? "cover" : "contain";
      else if (key === config.keys.speed) {
        var parsed = Math.round(Number(raw));
        if (isFinite(parsed)) {
          if (parsed < config.speedBounds[0]) parsed = config.speedBounds[0];
          if (parsed > config.speedBounds[1]) parsed = config.speedBounds[1];
          out.speed = parsed;
        }
      }
    }
    return out;
  }

  /* ------------------------------------------------------------------ *
   * The player, fetched once
   * ------------------------------------------------------------------ */

  var waiting: any[] = [];
  var pending = false;
  var failed = false;

  function whenPlayerReady(fn: any) {
    if (failed) return;
    if (win.lottie) {
      fn(win.lottie);
      return;
    }
    waiting.push(fn);
    if (pending) return;
    pending = true;

    var tag = doc.createElement("script");
    tag.src = config.playerSrc;
    tag.async = true;
    tag.onload = function () {
      if (!win.lottie) {
        // A 200 that is not the player is the same outcome as a 404.
        failed = true;
        waiting.length = 0;
        return;
      }
      var queued = waiting;
      waiting = [];
      for (var i = 0; i < queued.length; i++) queued[i](win.lottie);
    };
    tag.onerror = function () {
      /*
       * The whole feature stops here and every poster stays exactly as it is.
       * This is the branch the build step's absence lands in: if
       * `vendor-lottie` never ran, the page is a set of still illustrations
       * rather than a set of holes.
       */
      failed = true;
      waiting.length = 0;
    };
    (doc.head || doc.body || doc.documentElement).appendChild(tag);
  }

  /* ------------------------------------------------------------------ *
   * The cover gate
   * ------------------------------------------------------------------ */

  function dialogOpen() {
    var dialogs = doc.querySelectorAll(config.dialogSelector);
    for (var i = 0; i < dialogs.length; i++) {
      if (dialogs[i].getAttribute(config.openAttr) === "true") return true;
    }
    return false;
  }

  /* ------------------------------------------------------------------ *
   * Instances
   * ------------------------------------------------------------------ */

  /** Every block on the page, whether or not it has managed to load. */
  var entries: any[] = [];
  /** Those currently animating, capped at `config.maxPlaying`. */
  var playing: any[] = [];

  function indexOf(list: any[], item: any) {
    for (var i = 0; i < list.length; i++) {
      if (list[i] === item) return i;
    }
    return -1;
  }

  function stop(entry: any) {
    var at = indexOf(playing, entry);
    if (at !== -1) playing.splice(at, 1);
    if (entry.anim && entry.started) entry.anim.pause();
    entry.started = false;
  }

  /**
   * Whether an entry should be running right now.
   *
   * An off-screen block never runs, whatever its trigger — a `load`-triggered
   * animation twelve sections down is paid for on every frame and seen on none.
   */
  function wants(entry: any) {
    if (!entry.anim || entry.failed) return false;
    if (dialogOpen()) return false;
    if (!entry.visible) return false;
    if (entry.trigger === "view") return true;
    return entry.pageReady;
  }

  function pump() {
    // Release anything that has stopped qualifying first, so a block scrolling
    // away hands its slot to one scrolling in during the same pass.
    for (var i = playing.length - 1; i >= 0; i--) {
      if (!wants(playing[i])) stop(playing[i]);
    }
    for (var n = 0; n < entries.length; n++) {
      if (playing.length >= config.maxPlaying) return;
      var entry = entries[n];
      if (entry.started || !wants(entry)) continue;
      entry.started = true;
      playing.push(entry);
      if (entry.reverse) entry.anim.goToAndPlay(Math.max(entry.anim.totalFrames - 1, 0), true);
      else entry.anim.play();
    }
  }

  function mount(entry: any, lottie: any) {
    var anim;
    try {
      anim = lottie.loadAnimation({
        container: entry.mount,
        renderer: "svg",
        loop: entry.loop,
        autoplay: false,
        path: entry.src,
        rendererSettings: {
          // Must agree with the poster's `object-fit`, which `lottie-css.ts`
          // derives from the same encoded option.
          preserveAspectRatio: entry.fit === "cover" ? "xMidYMid slice" : "xMidYMid meet",
        },
      });
    } catch {
      entry.failed = true;
      return;
    }

    entry.anim = anim;
    anim.setSpeed(entry.speed / 100);
    anim.setDirection(entry.reverse ? -1 : 1);

    anim.addEventListener("DOMLoaded", function () {
      /*
       * Only now is the poster allowed to go. The player has produced a first
       * frame into the mount, which sits on top of the still, so the crossfade
       * never exposes an empty box.
       */
      entry.el.setAttribute(config.stateAttr, "ready");
      pump();
    });

    anim.addEventListener("data_failed", function () {
      entry.failed = true;
      stop(entry);
      pump();
    });

    // A non-looping animation gives its slot back when it finishes.
    anim.addEventListener("complete", function () {
      stop(entry);
      pump();
    });
  }

  /* ------------------------------------------------------------------ *
   * Setup
   * ------------------------------------------------------------------ */

  function setup() {
    var els = doc.querySelectorAll("[" + config.attr + "]");
    if (!els.length) return;

    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      var src = el.getAttribute(config.srcAttr);
      var mountEl = el.querySelector("[" + config.mountAttr + "]");
      // No asset picked, or a block saved before the mount existed. The poster
      // (or the empty box) is the whole rendering, and that is a valid page.
      if (!src || !mountEl) continue;

      var opts = readOpts(el);
      entries.push({
        el: el,
        mount: mountEl,
        src: src,
        loop: opts.loop,
        speed: opts.speed,
        reverse: opts.reverse,
        trigger: opts.trigger,
        fit: opts.fit,
        visible: false,
        pageReady: doc.readyState === "complete",
        started: false,
        failed: false,
        anim: null,
        requested: false,
      });
    }

    if (!entries.length) return;

    if (!win.IntersectionObserver) {
      /*
       * No observer means no way to know what is on screen. Rather than refuse
       * the feature, treat everything as visible and let the concurrency cap do
       * the rationing — this is a very old browser, and a still page would be
       * the worse outcome of the two.
       */
      for (var a = 0; a < entries.length; a++) {
        entries[a].visible = true;
        request(entries[a]);
      }
    } else {
      var observer = new win.IntersectionObserver(
        function (records: any) {
          for (var r = 0; r < records.length; r++) {
            var record = records[r];
            var entry = null;
            for (var e = 0; e < entries.length; e++) {
              if (entries[e].el === record.target) entry = entries[e];
            }
            if (!entry) continue;
            entry.visible = record.isIntersecting;
            if (record.isIntersecting) request(entry);
          }
          pump();
        },
        { rootMargin: MARGIN_PX + "px 0px " + MARGIN_PX + "px 0px" },
      );
      for (var b = 0; b < entries.length; b++) observer.observe(entries[b].el);

      /*
       * And measure anyway, shortly after. See `measure` — the observer is the
       * ongoing source of truth, but it cannot be relied on for the *first*
       * answer, and the first answer is the one that decides whether anything
       * above the fold ever moves.
       */
      win.setTimeout(measure, 300);
    }

    /*
     * The cover contract. The loading screen and the cover block both write
     * `data-open="false"` when they lift, and nothing else on the page touches
     * that attribute — so one subtree-wide observer is the entire integration,
     * exactly as it is for animation.
     */
    if (win.MutationObserver) {
      new win.MutationObserver(function () {
        pump();
      }).observe(doc.documentElement, {
        subtree: true,
        attributes: true,
        attributeFilter: [config.openAttr],
      });
    }

    if (doc.readyState === "complete") markPageReady();
    else win.addEventListener("load", markPageReady);
  }

  function markPageReady() {
    for (var i = 0; i < entries.length; i++) entries[i].pageReady = true;
    measure();
    pump();
  }

  /**
   * Works out what is on screen by measurement, as a backstop to the observer.
   *
   * **An IntersectionObserver does not always deliver.** A tab that is not
   * being rendered — which is where an invitation opened from a WhatsApp link
   * very often lands — can go a long time without a callback, and some
   * embedded WebViews never send the initial one at all. The animation runtime
   * carries a timer backstop for the same reason and says so.
   *
   * Only ever turns visibility *on*. The observer owns turning it off, because
   * it knows about scroll containers and transforms that a viewport rectangle
   * comparison does not.
   */
  function measure() {
    var height = win.innerHeight || 0;
    var width = win.innerWidth || 0;
    if (!height) return;

    for (var i = 0; i < entries.length; i++) {
      var entry = entries[i];
      if (entry.visible) continue;

      var rect = entry.el.getBoundingClientRect();
      var near =
        rect.bottom > -MARGIN_PX &&
        rect.top < height + MARGIN_PX &&
        rect.right > 0 &&
        rect.left < width;
      if (!near) continue;

      entry.visible = true;
      request(entry);
    }
  }

  /** Loads the player and this entry's animation, at most once per entry. */
  function request(entry: any) {
    if (entry.requested) return;
    entry.requested = true;
    whenPlayerReady(function (lottie: any) {
      mount(entry, lottie);
      pump();
    });
  }

  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", setup);
  else setup();
}

/**
 * The `<script>` tag for a published page.
 *
 * `</` is escaped because the serialized function is placed inside a `<script>`
 * element: an unescaped `</script>` anywhere in the source would close the
 * element early and dump the rest of the runtime onto the page as text.
 */
export const lottieScript = (playerSrc: string): string => {
  const body =
    "(" +
    stripForInlineScript(String(srgLottieRuntime)) +
    ")(document," +
    JSON.stringify(lottieRuntimeConfig(playerSrc)) +
    ")";
  return "<script>" + body.replace(/<\//g, "<\\/") + "</script>";
};
