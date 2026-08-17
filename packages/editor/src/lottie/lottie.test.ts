import { describe, expect, it } from "vitest";
import grapesjs, { type Component, type Editor } from "grapesjs";
import {
  DEFAULT_EDITOR_OPTIONS,
  HEADLESS_RENDER_OPTIONS,
} from "../components/Editor/constants/default-options";
import { renderProjectData } from "../render/render-project-data";
import { PluginLottie } from "../plugins/Lottie";
import { GjsPluginLottie, LOTTIE_TYPE } from "../plugins/Lottie/grapesjs-plugin";
import { buildLottieCss } from "./lottie-css";
import { collectLottieAssets } from "./collect";
import { lottieScript } from "./runtime";
import {
  clampLottieOpts,
  decodeLottieOpts,
  encodeLottieOpts,
  LOTTIE_ATTR,
  LOTTIE_DEFAULTS,
  LOTTIE_MOUNT_ATTR,
  LOTTIE_OPTS_ATTR,
  LOTTIE_POSTER_ATTR,
  LOTTIE_SPEED_BOUNDS,
  LOTTIE_SRC_ATTR,
  LOTTIE_STATE_ATTR,
} from "./vocabulary";

const PLAYER = "/vendor/lottie_light.min.js";

const headless = (): Editor =>
  grapesjs.init({
    headless: true,
    ...HEADLESS_RENDER_OPTIONS,
    plugins: [GjsPluginLottie],
  } as never);

const drop = (editor: Editor, props: Record<string, unknown> = {}): Component => {
  const wrapper = editor.Pages.getSelected()!.getMainComponent();
  const [block] = wrapper.append({ type: LOTTIE_TYPE, ...props });
  return block!;
};

/**
 * Deliberately not `block.find("[data-srg-lottie-poster]")`. GrapesJS does not
 * resolve a bare attribute selector against the model tree — it returns an empty
 * array with no error, which is exactly how the poster shipped without its `src`
 * the first time.
 */
const posterOf = (block: Component): Component | undefined =>
  block.components().models.find((child) => LOTTIE_POSTER_ATTR in (child.getAttributes() ?? {}));

describe("lottie vocabulary", () => {
  it("writes only non-defaults, so an untouched block stores nothing", () => {
    expect(encodeLottieOpts(LOTTIE_DEFAULTS)).toBe("");
    expect(encodeLottieOpts({ ...LOTTIE_DEFAULTS, speed: 150 })).toBe("sp:150");
    expect(encodeLottieOpts({ ...LOTTIE_DEFAULTS, loop: false, trigger: "load" })).toBe(
      "lp:0,tr:load",
    );
  });

  it("round-trips", () => {
    const opts = {
      loop: false,
      speed: 250,
      reverse: true,
      trigger: "load" as const,
      fit: "cover" as const,
    };
    expect(decodeLottieOpts(encodeLottieOpts(opts))).toEqual(opts);
  });

  /**
   * This runs on the published render path, where a hand-mangled attribute must
   * degrade to a working page rather than a 500.
   */
  it("never throws and never returns a partial", () => {
    expect(decodeLottieOpts(null)).toEqual(LOTTIE_DEFAULTS);
    expect(decodeLottieOpts("")).toEqual(LOTTIE_DEFAULTS);
    expect(decodeLottieOpts("garbage")).toEqual(LOTTIE_DEFAULTS);
    expect(decodeLottieOpts("sp:")).toEqual(LOTTIE_DEFAULTS);
    expect(decodeLottieOpts("sp:abc,nonsense:1")).toEqual(LOTTIE_DEFAULTS);
    // A truncated pair leaves the rest intact.
    expect(decodeLottieOpts("sp:150,lp")).toEqual({ ...LOTTIE_DEFAULTS, speed: 150 });
  });

  it("clamps speed to its bounds", () => {
    expect(clampLottieOpts({ speed: 99_999 }).speed).toBe(LOTTIE_SPEED_BOUNDS[1]);
    expect(clampLottieOpts({ speed: -5 }).speed).toBe(LOTTIE_SPEED_BOUNDS[0]);
    expect(clampLottieOpts({ speed: Number.NaN }).speed).toBe(LOTTIE_DEFAULTS.speed);
  });
});

describe("lottie stylesheet", () => {
  const css = buildLottieCss();

  /**
   * The property the whole block rests on, and the one most likely to be
   * re-litigated. The poster is what a guest sees when the player is blocked,
   * 404s, or is merely slow — so the *only* rule allowed to hide it must be
   * gated on a state the runtime writes after drawing a frame over it.
   *
   * If this test ever fails because somebody added a plain `opacity: 0`, the
   * change publishes an empty box on every invitation whose script did not run.
   */
  it("hides the poster only behind a runtime-written state", () => {
    const hiding = css
      .split("}")
      .filter((rule) => rule.includes("opacity: 0") || rule.includes("opacity:0"));

    expect(hiding.length).toBeGreaterThan(0);
    for (const rule of hiding) {
      expect(rule).toContain(`[${LOTTIE_STATE_ATTR}="ready"]`);
    }
  });

  it("reserves the box from a component style, not from this sheet", () => {
    // A bare `aspect-ratio: 1` here would beat every designer's Style Manager
    // sizing, because this sheet is emitted after the project's own rules.
    expect(css).toContain("aspect-ratio: var(--srg-lottie-ar, 1)");
    expect(css).not.toMatch(/aspect-ratio:\s*\d/);
  });

  /**
   * The still and the animation must be framed identically, or the handover
   * visibly jumps. The runtime knows the option — but the poster is on screen
   * long before the runtime is, so the sheet reads the encoded value directly.
   */
  it("matches the poster's fit to the player's, with no JavaScript", () => {
    expect(css).toContain(`[${LOTTIE_OPTS_ATTR}*="ft:cover"]`);
    expect(css).toContain("object-fit: cover");
    // And the token it selects on is one `encodeLottieOpts` actually writes.
    expect(encodeLottieOpts({ ...LOTTIE_DEFAULTS, fit: "cover" })).toContain("ft:cover");
  });
});

describe("the canvas", () => {
  /**
   * The block's box is reserved by this sheet, and a published page gets it from
   * `collectLottieAssets`. Without the same rules on the canvas the block
   * collapses to the height of its poster — a ~17 px sliver with no
   * `position: relative`, effectively unselectable — so a designer drops it and
   * finds nothing there. That is exactly what happened the first time.
   */
  it("carries the block's stylesheet", () => {
    expect(DEFAULT_EDITOR_OPTIONS.canvasCss).toContain(`[${LOTTIE_ATTR}]`);
    expect(DEFAULT_EDITOR_OPTIONS.canvasCss).toContain("aspect-ratio");
  });

  /**
   * The one guarantee that keeps every canvas-only sheet off a published page.
   * A published page's Lottie CSS comes from `collectLottieAssets`, which emits
   * nothing at all when the page has no animation.
   */
  it("does not leak its sheets into the headless render", () => {
    expect("canvasCss" in HEADLESS_RENDER_OPTIONS).toBe(false);
  });
});

describe("lottie runtime", () => {
  const script = lottieScript(PLAYER);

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
    expect(script.slice(0, -"</script>".length)).not.toContain("</script>");
  });

  it("carries its constants rather than closing over them", () => {
    expect(script).toContain(`"attr":"${LOTTIE_ATTR}"`);
    expect(script).toContain(`"playerSrc":"${PLAYER}"`);
    // The encoding table, so there is no second copy of it inside the runtime.
    expect(script).toContain('"speed":"sp"');
  });

  it("ships no comments or indentation to a guest on mobile data", () => {
    expect(script).not.toContain("/**");
    expect(script).not.toContain("\n  ");
  });

  /**
   * Reduced motion has to be answered before the player is requested, not after
   * — honouring the setting is also what saves the guest the whole download.
   */
  it("answers reduced motion before it fetches anything", () => {
    const gate = script.indexOf("prefers-reduced-motion");
    const fetchPlayer = script.indexOf("playerSrc");
    expect(gate).toBeGreaterThan(-1);
    // `playerSrc` appears first in the serialized *config*, which is appended
    // after the function body — so compare against its use inside the body.
    expect(script.indexOf("config.playerSrc")).toBeGreaterThan(gate);
    expect(fetchPlayer).toBeGreaterThan(-1);
  });
});

describe("collectLottieAssets", () => {
  it("returns null for a page with no animation, so it ships nothing", () => {
    expect(collectLottieAssets("<div>hello</div>", { playerSrc: PLAYER })).toBeNull();
  });

  it("returns the sheet and the script when the markup carries one", () => {
    const assets = collectLottieAssets(`<div ${LOTTIE_ATTR}></div>`, { playerSrc: PLAYER });
    expect(assets?.css).toContain(LOTTIE_POSTER_ATTR);
    expect(assets?.script).toContain(PLAYER);
  });
});

describe("the block, rendered headlessly", () => {
  /**
   * The `DOMParser` trap. A block whose `components` are an HTML string renders
   * on the canvas and **500s the published page**, because `DOMParser` does not
   * exist in Node. Rendering through the real headless path at `production` is
   * the only test that catches it.
   */
  it("renders through the production path", () => {
    const { html } = renderProjectData(
      {
        pages: [
          {
            frames: [
              {
                component: {
                  type: "wrapper",
                  components: [
                    { type: LOTTIE_TYPE, src: "/api/media/file/a.json", poster: "/p.webp" },
                  ],
                },
              },
            ],
          },
        ],
      } as never,
      { plugins: [PluginLottie], env: "production" },
    );

    expect(html).toContain(LOTTIE_ATTR);
    expect(html).toContain(`${LOTTIE_SRC_ATTR}="/api/media/file/a.json"`);
    expect(html).toContain(LOTTIE_MOUNT_ATTR);
    expect(html).toContain(`src="/p.webp"`);
  });

  /**
   * The poster is the no-JavaScript rendering. If the block ever stops emitting
   * an `<img>`, a page whose script is blocked shows an empty box rather than
   * the artwork — the failure ADR 0015 exists to prevent.
   */
  it("always emits a poster element", () => {
    const editor = headless();
    const block = drop(editor);
    expect(posterOf(block)).toBeDefined();
  });

  it("leaves the poster's src absent rather than empty when none is set", () => {
    const editor = headless();
    const block = drop(editor);
    // A blank `src` re-requests the page itself in some browsers; an absent one
    // renders nothing, which is the correct "no poster" appearance.
    expect(posterOf(block)!.getAttributes().src).toBeUndefined();
  });

  it("stores nothing for a block left on its defaults", () => {
    const editor = headless();
    const block = drop(editor);
    expect(block.getAttributes()[LOTTIE_OPTS_ATTR]).toBeUndefined();
  });

  it("re-derives its attributes from props on construction", () => {
    const editor = headless();
    // The shape a generator or a marketplace block arrives in: props only.
    const block = drop(editor, { src: "/a.json", speed: 200, trigger: "load" });
    const attrs = block.getAttributes();
    expect(attrs[LOTTIE_SRC_ATTR]).toBe("/a.json");
    expect(decodeLottieOpts(attrs[LOTTIE_OPTS_ATTR] as string)).toMatchObject({
      speed: 200,
      trigger: "load",
    });
  });

  it("drops the options attribute again when everything returns to default", () => {
    const editor = headless();
    const block = drop(editor, { speed: 200 });
    expect(block.getAttributes()[LOTTIE_OPTS_ATTR]).toBe("sp:200");
    block.set("speed" as never, LOTTIE_DEFAULTS.speed as never);
    expect(block.getAttributes()[LOTTIE_OPTS_ATTR]).toBeUndefined();
  });

  /** One row in Layers, and internals that cannot be dragged out of it. */
  it("behaves like one thing", () => {
    const editor = headless();
    const block = drop(editor);
    for (const child of block.components().models) {
      expect(child.get("draggable")).toBe(false);
      expect(child.get("removable")).toBe(false);
    }
  });
});
