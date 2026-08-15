/**
 * The animation runtime — one function, serialized into the published page.
 *
 * ## It cannot import, so it is given its constants instead
 *
 * The whole function is turned into text with `String(fn)`, which means every
 * identifier it closes over would be `undefined` by the time it runs. The
 * established answer in this codebase is to inline a copy of whatever the script
 * needs (see the naive-date parser in `Countdown/grapesjs-plugin.ts`), and the
 * copies are the reason those blocks each carry a "this is a copy of the tested
 * original" comment.
 *
 * This one takes a second argument instead. `animationScript()` serializes the
 * defaults and easing curves straight out of `vocabulary.ts` into the call, so
 * there is no second copy of them to drift — the runtime is generic and knows
 * nothing about any particular preset.
 *
 * ## Why it stamps elements while the page is still parsing
 *
 * The script is emitted **before** the markup it governs. Waiting for
 * `DOMContentLoaded` to hide anything would mean the guest sees the content,
 * then sees it vanish, then sees it animate in — a flash that is worst on
 * exactly the slow mobile connection this product is opened on. So a
 * `MutationObserver` stamps each element the moment the parser produces it, and
 * the heavier work (stagger, observers, triggers) waits for the document.
 *
 * That leaves one way to fail badly: stamping an element `pending` — which
 * pauses it at frame 0 of its entrance, i.e. invisible — and then dying before
 * the triggers are wired. `failsafe` is the answer: a 3-second timer that
 * un-stamps everything if `start()` never ran. A static invitation is a bad day;
 * a blank one is a refund.
 *
 * Reduced motion is checked in the first statement, before anything is stamped,
 * so a guest who asked for no motion never has an element hidden on their behalf.
 *
 * Element lookup is by `data-*` and class only, never by id: `withUniqueIds`
 * rewrites duplicate ids in the rendered string *after* this text is frozen, so
 * an id in here would address row 1 of a repeat forever.
 *
 * Written with indexed loops and no spread, iteration or optional chaining —
 * downlevelling any of those emits helper functions that live outside the
 * function body and would be lost in serialization.
 */

import { EASINGS, slotDefaults, type SlotId } from "./vocabulary";

export type AnimRuntimeSlotDefaults = {
  d: number;
  dl: number;
  e: string;
  dist: number;
  dir: string;
  i: number;
};

export type AnimRuntimeConfig = {
  /** Easing id → cubic-bezier, straight from `EASINGS`. */
  ease: Record<string, string>;
  /** Per-slot defaults, straight from `slotDefaults`. */
  slots: Record<SlotId, AnimRuntimeSlotDefaults>;
};

const slotConfig = (slot: SlotId): AnimRuntimeSlotDefaults => {
  const defaults = slotDefaults(slot, "");
  return {
    d: defaults.duration,
    dl: defaults.delay,
    e: defaults.easing,
    dist: defaults.distance,
    dir: defaults.direction,
    i: defaults.intensity,
  };
};

/** Everything the runtime needs to know, derived from the vocabulary. */
export const runtimeConfig = (): AnimRuntimeConfig => {
  const ease: Record<string, string> = {};
  for (let n = 0; n < EASINGS.length; n++) {
    ease[EASINGS[n]!.id] = EASINGS[n]!.value;
  }
  return {
    ease,
    slots: { in: slotConfig("in"), loop: slotConfig("loop"), out: slotConfig("out") },
  };
};

/*
 * `var` and `any` are deliberate below, not oversights. This function is
 * serialized with `String(fn)`, so anything the compiler downlevels into a
 * helper — `let` in a loop closure, spread, iteration — would emit that helper
 * outside the function body, where serialization cannot reach it.
 */
/* eslint-disable @typescript-eslint/no-explicit-any, no-var, @typescript-eslint/no-unused-vars */

export function srgAnimRuntime(
  doc: Document,
  config: AnimRuntimeConfig,
  options?: { only?: any },
): any {
  var win: any = doc.defaultView;
  if (!win) return;

  // `only` is the editor's per-element preview: resolve one element's custom
  // properties and stop. No observers, no listeners, no timers — the panel calls
  // it on every slider tick, so it has to be free of side effects.
  //
  // Deliberately ahead of the reduced-motion check. That setting is about motion
  // imposed on a reader; a designer pressing Play in an authoring tool has asked
  // for this one animation, and refusing would leave them unable to author any.
  if (!options || !options.only) {
    try {
      if (
        win.matchMedia &&
        win.matchMedia("(prefers-reduced-motion: reduce)").matches
      ) {
        return;
      }
    } catch (error) {
      // matchMedia is absent in a handful of embedded webviews. Treat a missing
      // answer as "no preference" — the alternative is refusing to animate for
      // everybody using an in-app browser, which is most of this audience.
    }
  }

  var SELECTOR = "[data-anim-in],[data-anim-loop],[data-anim-out]";
  var STATE = "data-anim-state";
  var OFF = "data-anim-off";
  var COVER = ".srg-dialog";
  var WILL_CHANGE_BUDGET = 6;
  /** R3: however many rows there are, the last one starts within this. */
  var STAGGER_TAIL_CAP = 600;
  /** R3: past this, a stagger reads as a loading spinner rather than a flourish. */
  var STAGGER_ROW_LIMIT = 15;

  // Direction is the direction of *travel*. An entrance starts opposite it; an
  // exit ends along it.
  var TRAVEL: any = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
  // The clip inset sits on the side the reveal travels toward.
  var CLIP: any = { up: "ct", down: "cb", left: "cl", right: "cr" };
  // A stretch is anchored opposite its travel.
  var ORIGIN: any = {
    up: ["center", "bottom"],
    down: ["center", "top"],
    left: ["right", "center"],
    right: ["left", "center"],
  };

  var root = doc.documentElement;
  var items: any[] = [];
  var byElement = new win.WeakMap();
  var seen = new win.WeakSet();
  var willChange = 0;
  var gated = false;
  var hasCover = false;
  var started = false;
  var observer: any = null;

  /* ---------------------------------------------------------------- *
   * Decoding
   * ---------------------------------------------------------------- */

  // No clamping here: the panel clamps on the way in and `decodeOpts` clamps on
  // the way out. A hand-edited attribute asking for a nine-second fade gets a
  // nine-second fade rather than a silently different one.
  function decode(raw: string | null, slot: string) {
    var base = config.slots[slot as SlotId];
    var out = {
      d: base.d,
      dl: base.dl,
      e: base.e,
      dist: base.dist,
      dir: base.dir,
      i: base.i,
    };
    if (!raw) return out;

    var parts = raw.split(",");
    for (var n = 0; n < parts.length; n++) {
      var separator = parts[n]!.indexOf(":");
      if (separator < 0) continue;
      var key = parts[n]!.slice(0, separator);
      var value = parts[n]!.slice(separator + 1);
      var num = Number(value);
      var numeric = value !== "" && isFinite(num);

      if (key === "d" && numeric) out.d = num;
      else if (key === "dl" && numeric) out.dl = num;
      else if (key === "dist" && numeric) out.dist = num;
      else if (key === "i" && numeric) out.i = num;
      else if (key === "e" && config.ease[value]) out.e = value;
      else if (key === "dir" && TRAVEL[value]) out.dir = value;
    }
    return out;
  }

  /* ---------------------------------------------------------------- *
   * Stamping
   * ---------------------------------------------------------------- */

  function setClip(style: any, dir: string) {
    var sides = ["ct", "cr", "cb", "cl"];
    for (var n = 0; n < sides.length; n++) {
      style.setProperty(
        "--ain-" + sides[n],
        CLIP[dir] === sides[n] ? "100%" : "0%",
      );
    }
  }

  /**
   * Translates an element's `data-anim-*` attributes into the custom properties
   * the stylesheet reads.
   *
   * Split out from `stamp` so the editor's per-element preview can call it
   * through the `only` option below. Without that, the canvas fell back to the
   * CSS defaults — a designer typed a 6350ms speed, pressed Play, and watched it
   * run at 4s, which makes every slider in the panel a guess.
   */
  function writeVars(el: any) {
    var style = el.style;
    var hasIn = el.hasAttribute("data-anim-in");
    var hasLoop = el.hasAttribute("data-anim-loop");
    var hasOut = el.hasAttribute("data-anim-out");

    if (hasIn) {
      var into = decode(el.getAttribute("data-anim-in-opts"), "in");
      var inTravel = TRAVEL[into.dir];
      style.setProperty("--ain-d", into.d + "ms");
      style.setProperty("--ain-dl", into.dl + "ms");
      style.setProperty("--ain-e", config.ease[into.e]);
      style.setProperty("--ain-i", String(into.i));
      style.setProperty("--ain-dx", -inTravel[0] * into.dist + "px");
      style.setProperty("--ain-dy", -inTravel[1] * into.dist + "px");
      setClip(style, into.dir);
      style.setProperty("--ain-ox", ORIGIN[into.dir][0]);
      style.setProperty("--ain-oy", ORIGIN[into.dir][1]);
      var vertical = into.dir === "up" || into.dir === "down";
      style.setProperty("--ain-sx", vertical ? "1" : "0");
      style.setProperty("--ain-sy", vertical ? "0" : "1");
    }

    if (hasLoop) {
      var loop = decode(el.getAttribute("data-anim-loop-opts"), "loop");
      style.setProperty("--alp-d", loop.d + "ms");
      style.setProperty("--alp-i", String(loop.i));
    }

    if (hasOut) {
      var exit = decode(el.getAttribute("data-anim-out-opts"), "out");
      var outTravel = TRAVEL[exit.dir];
      style.setProperty("--aout-d", exit.d + "ms");
      style.setProperty("--aout-dl", exit.dl + "ms");
      style.setProperty("--aout-e", config.ease[exit.e]);
      style.setProperty("--aout-i", String(exit.i));
      style.setProperty("--aout-dx", outTravel[0] * exit.dist + "px");
      style.setProperty("--aout-dy", outTravel[1] * exit.dist + "px");
    }
  }

  function stamp(el: any) {
    if (seen.has(el)) return;
    seen.add(el);

    writeVars(el);

    var hasIn = el.hasAttribute("data-anim-in");
    var hasLoop = el.hasAttribute("data-anim-loop");
    var hasOut = el.hasAttribute("data-anim-out");

    var trigger = el.getAttribute("data-anim-trigger") || "view";
    var item = {
      el: el,
      hasIn: hasIn,
      hasLoop: hasLoop,
      hasOut: hasOut,
      trigger: trigger,
      replay: el.getAttribute("data-anim-replay") === "1",
      // C2: the cover is visible from the first frame, so anything inside it
      // plays immediately and is exempt from the gate below.
      inCover: !!(el.closest && el.closest(COVER)),
      played: false,
      promoted: false,
    };

    items.push(item);
    byElement.set(el, item);

    // The only line in this file that can hide anything.
    if (hasIn) el.setAttribute(STATE, "pending");
  }

  function stampTree(node: any) {
    if (node.matches && node.matches(SELECTOR)) stamp(node);
    if (!node.querySelectorAll) return;
    var found = node.querySelectorAll(SELECTOR);
    for (var n = 0; n < found.length; n++) stamp(found[n]);
  }

  /* ---------------------------------------------------------------- *
   * Playing
   * ---------------------------------------------------------------- */

  function promote(item: any) {
    if (item.promoted) return;
    item.promoted = true;
    // `transform` does nothing to an inline box, so half the presets would be a
    // plain fade. Reading computed style is deferred to here so it happens once
    // per element that actually plays, not once per element on the page.
    try {
      if (win.getComputedStyle(item.el).display === "inline") {
        item.el.style.display = "inline-block";
      }
    } catch (error) {
      // A detached element has no computed style. Nothing to promote.
    }
  }

  function reserveWillChange(el: any) {
    if (willChange >= WILL_CHANGE_BUDGET) return;
    willChange++;
    el.style.willChange = "opacity, transform";
  }

  function releaseWillChange(el: any) {
    if (!el.style.willChange) return;
    el.style.willChange = "";
    willChange--;
  }

  // P1: an animated child of an animating ancestor waits. Two entrances running
  // at once multiply their opacities (0.5 × 0.5) and compound their transforms,
  // which reads as a bug rather than as a flourish.
  function blockingAncestor(el: any) {
    var node = el.parentElement;
    while (node) {
      var state = node.getAttribute ? node.getAttribute(STATE) : null;
      if (state === "pending" || state === "entering") return node;
      node = node.parentElement;
    }
    return null;
  }

  function play(item: any) {
    if (item.played) return;
    // C1: the cover is `fixed inset-0`, so every element beneath it reports as
    // visible. Without this gate the whole page would burn its animation while
    // the guest is still looking at the closed cover.
    if (gated && !item.inCover) return;

    var blocker = blockingAncestor(item.el);
    if (blocker) {
      blocker.addEventListener(
        "animationend",
        function () {
          play(item);
        },
        { once: true },
      );
      return;
    }

    item.played = true;
    promote(item);

    if (item.hasIn) {
      reserveWillChange(item.el);
      item.el.setAttribute(STATE, "entering");
    } else if (item.hasLoop) {
      item.el.setAttribute(STATE, "looping");
    }
  }

  // E2: an exit runs only from a settled state, so a fast scroll can never
  // cross-fade an element against its own entrance.
  function leave(item: any) {
    var state = item.el.getAttribute(STATE);
    if (state !== "idle" && state !== "looping") return;
    reserveWillChange(item.el);
    item.el.setAttribute(STATE, "leaving");
  }

  function rearm(item: any) {
    if (!item.hasIn) return;
    item.el.setAttribute(STATE, "pending");
    item.played = false;
  }

  doc.addEventListener("animationend", function (event: any) {
    var el = event.target;
    if (!el || !el.getAttribute) return;
    // Other people's animations — a designer's own keyframes, a block's CSS —
    // must not drive this machine.
    if (String(event.animationName).indexOf("srg-anim-") !== 0) return;

    var state = el.getAttribute(STATE);
    if (state === "entering") {
      releaseWillChange(el);
      // E1: the entrance ends at identity and every loop begins there, so the
      // handoff needs no reset.
      el.setAttribute(STATE, el.hasAttribute("data-anim-loop") ? "looping" : "idle");
    } else if (state === "leaving") {
      releaseWillChange(el);
      var item = byElement.get(el);
      if (item) rearm(item);
      else el.setAttribute(STATE, "pending");
    }
  });

  /* ---------------------------------------------------------------- *
   * Stagger
   * ---------------------------------------------------------------- */

  function applyStagger() {
    var containers = doc.querySelectorAll("[data-anim-stagger]");
    for (var c = 0; c < containers.length; c++) {
      var container = containers[c]!;
      var step = Number(container.getAttribute("data-anim-stagger"));
      if (!isFinite(step) || step <= 0) continue;

      var candidates = container.querySelectorAll("[data-anim-in]");
      var targets: any[] = [];
      for (var t = 0; t < candidates.length; t++) {
        // A nested stagger owns its own rows; without this the delays of the
        // outer and inner containers would compound.
        if (candidates[t]!.closest("[data-anim-stagger]") !== container) continue;
        targets.push(candidates[t]);
      }
      if (targets.length < 2 || targets.length >= STAGGER_ROW_LIMIT) continue;

      var capped = Math.min(step, STAGGER_TAIL_CAP / (targets.length - 1));
      for (var n = 0; n < targets.length; n++) {
        var style = targets[n].style;
        var base = parseFloat(style.getPropertyValue("--ain-dl")) || 0;
        style.setProperty("--ain-dl", base + n * capped + "ms");
      }
    }
  }

  /* ---------------------------------------------------------------- *
   * The cover gate
   * ---------------------------------------------------------------- */

  function coverOpen() {
    return !!doc.querySelector(COVER + '[data-open="true"]');
  }

  function release() {
    if (!gated || coverOpen()) return;
    gated = false;

    for (var n = 0; n < items.length; n++) {
      var item = items[n];
      if (item.inCover) continue;
      if (item.trigger === "load" || item.trigger === "cover") play(item);
    }

    // `view` items were reported visible while the cover covered them and were
    // refused. Re-observing forces a fresh reading now that it is gone.
    if (!observer) return;
    for (var v = 0; v < items.length; v++) {
      if (items[v].trigger !== "view") continue;
      observer.unobserve(items[v].el);
      observer.observe(items[v].el);
    }
  }

  function watchCover() {
    if (!win.MutationObserver) return;
    var watcher = new win.MutationObserver(function () {
      if (coverOpen()) return;
      watcher.disconnect();
      release();
    });
    watcher.observe(doc.body || root, {
      attributes: true,
      attributeFilter: ["data-open"],
      subtree: true,
    });
  }

  /* ---------------------------------------------------------------- *
   * Start
   * ---------------------------------------------------------------- */

  function onIntersect(entries: any) {
    for (var n = 0; n < entries.length; n++) {
      var entry = entries[n];
      var item = byElement.get(entry.target);
      if (!item) continue;

      if (entry.isIntersecting) {
        if (item.hasLoop) item.el.removeAttribute(OFF);
        if (item.trigger === "view") play(item);
        continue;
      }

      // A loop nobody can see still costs a compositor frame every 16ms.
      if (item.hasLoop) item.el.setAttribute(OFF, "");
      if (!item.played || !item.replay) continue;
      // E3: an exit is only ever offered alongside replay, so an element that
      // leaves can always come back.
      if (item.hasOut) leave(item);
      else rearm(item);
    }
  }

  var failsafe = win.setTimeout(function () {
    if (started) return;
    root.removeAttribute("data-anim-ready");
    var held = doc.querySelectorAll("[" + STATE + '="pending"]');
    for (var n = 0; n < held.length; n++) held[n]!.removeAttribute(STATE);
  }, 3000);

  function start() {
    if (started) return;
    started = true;
    win.clearTimeout(failsafe);
    if (parser) parser.disconnect();

    stampTree(root);
    applyStagger();

    hasCover = !!doc.querySelector(COVER);
    gated = hasCover && coverOpen();
    if (gated) watchCover();

    if (win.IntersectionObserver) {
      observer = new win.IntersectionObserver(onIntersect, {
        // Wait until the element is a little way onto the screen, so it is not
        // already half-read by the time it finishes arriving.
        rootMargin: "0px 0px -12% 0px",
        threshold: 0,
      });
      for (var o = 0; o < items.length; o++) observer.observe(items[o].el);
    }

    // `requestAnimationFrame` does not fire in a tab that is not rendering, and
    // an invitation opened from a WhatsApp link very often lands in a background
    // tab. Relying on it alone left every `load` element stamped `pending` —
    // which is to say invisible — until the guest happened to focus the tab.
    // The timer is the backstop; `play` is idempotent, so whichever runs first
    // wins and the other is a no-op.
    var kicked = false;
    var kick = function () {
      if (kicked) return;
      kicked = true;
      for (var n = 0; n < items.length; n++) {
        var item = items[n];
        if (item.inCover || item.trigger === "load") {
          play(item);
        } else if (item.trigger === "cover" && !hasCover) {
          // A `cover` trigger on a page with no cover would wait forever.
          play(item);
        } else if (!observer && item.trigger === "view") {
          // No IntersectionObserver: show everything rather than nothing.
          play(item);
        }
      }
    };

    if (win.requestAnimationFrame) win.requestAnimationFrame(kick);
    win.setTimeout(kick, 60);
  }

  // The editor's one-element preview stops here — vars resolved, nothing armed.
  // The caller sets the lifecycle state itself, because it knows which slot the
  // designer asked to see.
  if (options && options.only) {
    writeVars(options.only);
    return;
  }

  var parser: any = null;
  if (win.MutationObserver) {
    parser = new win.MutationObserver(function (records: any) {
      for (var r = 0; r < records.length; r++) {
        var added = records[r].addedNodes;
        for (var a = 0; a < added.length; a++) {
          if (added[a].nodeType === 1) stampTree(added[a]);
        }
      }
    });
    parser.observe(root, { childList: true, subtree: true });
  }

  root.setAttribute("data-anim-ready", "");

  if (doc.readyState === "loading") {
    doc.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }

  /**
   * Teardown, for the editor canvas only.
   *
   * A published page never calls this — the runtime lives as long as the
   * document does. The canvas is the opposite case: `anim:preview` starts a run
   * on a document that stays alive afterwards, and without this its observers
   * would keep firing and re-stamping elements the designer had just cleared,
   * leaving them invisible and unselectable.
   */
  return function dispose() {
    if (parser) parser.disconnect();
    if (observer) observer.disconnect();
    win.clearTimeout(failsafe);
    doc.removeEventListener("DOMContentLoaded", start);
  };
}

/* eslint-enable @typescript-eslint/no-explicit-any, no-var, @typescript-eslint/no-unused-vars */

/**
 * Comments and indentation out of serialized source.
 *
 * `String(fn)` returns the source *text*, so without this every explanatory
 * comment in this file — and every tab of indentation — is downloaded by every
 * guest opening the invitation on mobile data. It roughly halves the payload,
 * and it keeps internal commentary off a page strangers can read.
 *
 * Deliberately not a minifier. Newlines are preserved, so automatic semicolon
 * insertion behaves exactly as it did in the source; only comments and leading
 * whitespace go. String literals are tracked so a `//` inside one survives.
 *
 * The one thing it cannot see is a regex literal — `/x/` would be read as the
 * start of a comment. The runtime contains none, and `animation-css.test.ts`
 * parses the output with `new Function` so mangling it would fail there rather
 * than on a published page.
 */
const stripForInlineScript = (source: string): string => {
  let out = "";
  let quote = "";

  for (let index = 0; index < source.length; index++) {
    const char = source[index]!;
    const next = source[index + 1];

    if (quote) {
      out += char;
      if (char === "\\") {
        out += source[++index] ?? "";
      } else if (char === quote) {
        quote = "";
      }
      continue;
    }

    if (char === '"' || char === "'" || char === "`") {
      quote = char;
      out += char;
      continue;
    }

    if (char === "/" && next === "/") {
      while (index < source.length && source[index] !== "\n") index++;
      out += "\n";
      continue;
    }

    if (char === "/" && next === "*") {
      index += 2;
      while (index < source.length && !(source[index] === "*" && source[index + 1] === "/")) {
        index++;
      }
      index++;
      continue;
    }

    out += char;
  }

  return out
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .join("\n");
};

/**
 * The `<script>` tag for a published page.
 *
 * `</` is escaped because the serialized function is being placed inside a
 * `<script>` element: an unescaped `</script>` anywhere in the source would
 * close the element early and dump the rest of the runtime onto the page as
 * text.
 */
export const animationScript = (): string => {
  const body =
    "(" +
    stripForInlineScript(String(srgAnimRuntime)) +
    ")(document," +
    JSON.stringify(runtimeConfig()) +
    ")";
  return "<script>" + body.replace(/<\//g, "<\\/") + "</script>";
};
