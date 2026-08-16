import { describe, expect, it } from "vitest";
import { buildLoaderCss } from "./loader-css";
import { collectLoaderAssets } from "./collect";
import { loaderRuntimeConfig, loaderScript, srgLoaderRuntime } from "./runtime";
import {
  clampLoaderOpts,
  CSS_FAILSAFE_MS,
  decodeLoaderOpts,
  encodeLoaderOpts,
  LOADER_ATTR,
  LOADER_BOUNDS,
  LOADER_DEFAULTS,
  LOADER_OPTS_ATTR,
} from "./vocabulary";

describe("loader vocabulary", () => {
  it("writes only non-defaults, so an untouched overlay stores nothing", () => {
    expect(encodeLoaderOpts(LOADER_DEFAULTS)).toBe("");
    expect(encodeLoaderOpts({ ...LOADER_DEFAULTS, fade: 200 })).toBe("fade:200");
    expect(encodeLoaderOpts({ min: 0, fade: 200, timeout: 5000 })).toBe(
      "min:0,fade:200,timeout:5000",
    );
  });

  it("round-trips", () => {
    const opts = { min: 1200, fade: 250, timeout: 6000 };
    expect(decodeLoaderOpts(encodeLoaderOpts(opts))).toEqual(opts);
  });

  /**
   * This runs on the published render path, where a hand-mangled attribute must
   * degrade to a working page rather than a 500.
   */
  it("never throws and never returns a partial", () => {
    expect(decodeLoaderOpts(null)).toEqual(LOADER_DEFAULTS);
    expect(decodeLoaderOpts("")).toEqual(LOADER_DEFAULTS);
    expect(decodeLoaderOpts("garbage")).toEqual(LOADER_DEFAULTS);
    expect(decodeLoaderOpts("fade:")).toEqual(LOADER_DEFAULTS);
    expect(decodeLoaderOpts("fade:abc,nonsense:1")).toEqual(LOADER_DEFAULTS);
    // A truncated pair leaves the rest intact.
    expect(decodeLoaderOpts("min:1200,fade")).toEqual({
      ...LOADER_DEFAULTS,
      min: 1200,
    });
  });

  it("clamps every field to its bounds", () => {
    const huge = clampLoaderOpts({ min: 99999, fade: 99999, timeout: 99999 });
    expect(huge.min).toBe(LOADER_BOUNDS.min[1]);
    expect(huge.fade).toBe(LOADER_BOUNDS.fade[1]);
    expect(huge.timeout).toBe(LOADER_BOUNDS.timeout[1]);

    const tiny = clampLoaderOpts({ min: -5, fade: -5, timeout: -5 });
    expect(tiny.min).toBe(LOADER_BOUNDS.min[0]);
    expect(tiny.timeout).toBe(LOADER_BOUNDS.timeout[0]);
  });

  /**
   * The ordering the whole safety design rests on. A JS timeout allowed to
   * exceed the CSS failsafe would let the stylesheet reveal the page *while the
   * runtime still thinks it is loading* — the splash would vanish mid-load on
   * exactly the slow connection it exists for.
   */
  it("cannot configure a JS timeout at or beyond the CSS failsafe", () => {
    expect(LOADER_BOUNDS.timeout[1]).toBeLessThan(CSS_FAILSAFE_MS);
    expect(clampLoaderOpts({ timeout: 999_999 }).timeout).toBeLessThan(
      CSS_FAILSAFE_MS,
    );
  });
});

describe("loader stylesheet", () => {
  const css = buildLoaderCss();

  it("reveals the page with no JavaScript at all", () => {
    // The failsafe is a CSS animation, not a timer — a timer would be the very
    // thing being insured against.
    expect(css).toContain(`${CSS_FAILSAFE_MS}ms forwards`);
    expect(css).toContain("@keyframes srg-loader-failsafe");
    expect(css).toMatch(/@keyframes srg-loader-failsafe\s*\{[^}]*to\s*\{[^}]*visibility: hidden/);
  });

  it("lets a live runtime disarm the failsafe", () => {
    expect(css).toMatch(/\[data-srg-loader-armed\]\s*\{\s*animation: none/);
  });

  /** An `opacity: 0` overlay still swallows every tap. */
  it("stops hit-testing once dismissed", () => {
    const done = css.slice(css.indexOf('[data-srg-loader-state="done"]'));
    expect(done).toContain("pointer-events: none");
    expect(done).toContain("visibility: hidden");
  });

  it("honours reduced motion", () => {
    expect(css).toContain("prefers-reduced-motion: reduce");
  });
});

describe("loader runtime", () => {
  const script = loaderScript();

  /**
   * `stripForInlineScript` cannot see a regex literal — it would read `/` as the
   * start of a comment and eat the rest of the line. Parsing the real serialized
   * output is what makes that fail here instead of on a published page.
   */
  it("survives serialization as parseable JavaScript", () => {
    const body = script.replace(/^<script>/, "").replace(/<\/script>$/, "");
    expect(() => new Function(body.replace(/<\\\//g, "</"))).not.toThrow();
  });

  it("escapes a closing script tag", () => {
    expect(script).not.toContain("</script>" + "x");
    expect(script.slice(0, -"</script>".length)).not.toContain("</script>");
  });

  it("carries its constants rather than closing over them", () => {
    // It cannot import, so the vocabulary is serialized into the call.
    expect(script).toContain('"attr":"data-srg-loader"');
    expect(script).toContain(`"timeout":${LOADER_DEFAULTS.timeout}`);
  });

  it("ships no comments or indentation to a guest on mobile data", () => {
    expect(script).not.toContain("/**");
    expect(script).not.toContain("\n  ");
  });
});

/**
 * The runtime driven directly against a hand-rolled document, because this
 * package's vitest has no jsdom and the behaviour under test is entirely about
 * *when* the DOM is queried.
 */
describe("loader runtime, against the parse order it actually ships in", () => {
  type FakeEl = {
    attrs: Record<string, string>;
    style: { setProperty(name: string, value: string): void };
    props: Record<string, string>;
    setAttribute(name: string, value: string): void;
    getAttribute(name: string): string | null;
  };

  const makeEl = (opts?: string): FakeEl => {
    const attrs: Record<string, string> = { [LOADER_ATTR]: "" };
    if (opts) attrs[LOADER_OPTS_ATTR] = opts;
    const props: Record<string, string> = {};
    return {
      attrs,
      props,
      style: {
        setProperty: (name, value) => {
          props[name] = value;
        },
      },
      setAttribute: (name, value) => {
        attrs[name] = value;
      },
      getAttribute: (name) => attrs[name] ?? null,
    };
  };

  /** A document that has not parsed its body yet — which is when the script runs. */
  const makeDoc = (els: FakeEl[]) => {
    const listeners: Record<string, (() => void)[]> = {};
    const timers: { fn: () => void; ms: number }[] = [];
    let parsed = false;

    const win = {
      Date,
      setTimeout: (fn: () => void, ms: number) => {
        timers.push({ fn, ms });
        return timers.length;
      },
      addEventListener: (name: string, fn: () => void) => {
        (listeners[name] ??= []).push(fn);
      },
    };

    const doc = {
      readyState: "loading",
      defaultView: win,
      fonts: undefined,
      querySelectorAll: () => (parsed ? els : []),
      addEventListener: (name: string, fn: () => void) => {
        (listeners[name] ??= []).push(fn);
      },
    };

    return {
      doc,
      timers,
      fire: (name: string) => (listeners[name] ?? []).forEach((fn) => fn()),
      finishParsing: () => {
        parsed = true;
        doc.readyState = "complete";
      },
      runTimersUpTo: (ms: number) =>
        timers.filter((t) => t.ms <= ms).forEach((t) => t.fn()),
    };
  };

  /**
   * The bug this file exists to prevent. The script is emitted **before** the
   * markup, so the first version queried, found nothing, returned early, and
   * never armed — leaving every `load` animation gated behind a splash nothing
   * would ever dismiss. An entrance held `pending` is invisible, so that is not
   * a lingering splash, it is lost content.
   */
  it("does not give up when its markup has not been parsed yet", () => {
    const el = makeEl();
    const env = makeDoc([el]);

    srgLoaderRuntime(env.doc, loaderRuntimeConfig());

    // Nothing found yet, and correctly so — but it must not have bailed.
    expect(el.attrs["data-srg-loader-armed"]).toBeUndefined();

    env.finishParsing();
    env.fire("DOMContentLoaded");

    expect(el.attrs["data-srg-loader-armed"]).toBe("");
    expect(el.props["--srg-loader-fade"]).toBe(`${LOADER_DEFAULTS.fade}ms`);
  });

  it("dismisses, and closes the cover contract when it does", () => {
    const el = makeEl("min:0");
    const env = makeDoc([el]);

    srgLoaderRuntime(env.doc, loaderRuntimeConfig());
    env.finishParsing();
    env.fire("DOMContentLoaded");

    expect(el.attrs["data-srg-loader-state"]).toBe("done");
    // The half the animation gate reads. Without it, entrances stay invisible.
    expect(el.attrs["data-open"]).toBe("false");
  });

  /**
   * The ceiling is scheduled before the document is parsed and re-queries at
   * fire time, so a page whose setup never ran still dismisses.
   */
  it("dismisses from the emergency ceiling even if setup never ran", () => {
    const el = makeEl();
    const env = makeDoc([el]);

    srgLoaderRuntime(env.doc, loaderRuntimeConfig());
    // DOMContentLoaded never fires — setup is skipped entirely.
    env.finishParsing();
    env.runTimersUpTo(LOADER_BOUNDS.timeout[1]);

    expect(el.attrs["data-srg-loader-state"]).toBe("done");
    expect(el.attrs["data-open"]).toBe("false");
  });

  it("reads per-overlay options off the attribute", () => {
    const el = makeEl("fade:250,min:0");
    const env = makeDoc([el]);

    srgLoaderRuntime(env.doc, loaderRuntimeConfig());
    env.finishParsing();
    env.fire("DOMContentLoaded");

    expect(el.props["--srg-loader-fade"]).toBe("250ms");
  });

  it("does nothing at all on a page with no overlay", () => {
    const env = makeDoc([]);
    env.finishParsing();
    expect(() =>
      srgLoaderRuntime(env.doc, loaderRuntimeConfig()),
    ).not.toThrow();
  });
});

describe("collectLoaderAssets", () => {
  /**
   * The property that makes the feature free for every invitation that does not
   * use it: such a page publishes byte-identical to how it published before.
   */
  it("returns null for a page with no loading screen", () => {
    expect(collectLoaderAssets("<div>Selamat datang</div>")).toBeNull();
    expect(collectLoaderAssets("")).toBeNull();
  });

  it("returns css and a script when the markup has one", () => {
    const assets = collectLoaderAssets(`<section ${LOADER_ATTR}=""></section>`);
    expect(assets).not.toBeNull();
    expect(assets!.css).toContain("srg-loader-failsafe");
    expect(assets!.script.startsWith("<script>")).toBe(true);
  });
});
