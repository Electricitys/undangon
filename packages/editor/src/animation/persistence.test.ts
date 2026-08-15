import { describe, expect, it } from "vitest";
import grapesjs, { type Component, type Editor } from "grapesjs";
import { HEADLESS_RENDER_OPTIONS } from "../components/Editor/constants/default-options";
import { renderProjectData } from "../render/render-project-data";
import { withUniqueIds } from "../render/repeat-row-ids";
import { serializeBlock } from "../blocks";
import { validateProject } from "../spec/validate-project";
import { withRepeatCounts } from "../data-sources/repeat-counts";
import { GjsPluginRepeat } from "../plugins/Repeat/grapesjs-plugin";
import { PluginRepeat } from "../plugins/Repeat";
import { collectAnimationAssets } from "./collect";
import {
  ANIM_ATTR,
  EMPTY_ANIMATION,
  readAnimation,
  slotDefaults,
  writeAnimation,
} from "./vocabulary";

/**
 * Animation as saved data.
 *
 * Headless throughout, which is the environment `renderProjectData` builds — so
 * every assertion here doubles as proof the attributes survive a published
 * render rather than only a canvas one.
 *
 * The load-bearing claim of the whole design is that animation needed no schema
 * change: it rides on component attributes, which already serialize, already
 * pass `validateProject`, and already travel with a sold block. Those are the
 * three things this file checks.
 */

const project = (components: unknown[]) => ({
  pages: [{ frames: [{ component: { type: "wrapper", components } }] }],
});

const headless = (components: unknown[]): Editor =>
  grapesjs.init({
    headless: true,
    ...HEADLESS_RENDER_OPTIONS,
    projectData: project(components),
  } as never);

const firstChild = (editor: Editor): Component =>
  editor.Pages.getSelected()!.getMainComponent().components().at(0)!;

const animated = {
  tagName: "div",
  attributes: {
    [ANIM_ATTR.trigger]: "view",
    [ANIM_ATTR.in]: "rise",
    [ANIM_ATTR.inOpts]: "d:900,e:gentle",
  },
  components: [{ type: "textnode", content: "Bride & Groom" }],
};

describe("animation attributes as saved data", () => {
  it("round-trips through getProjectData", () => {
    const editor = headless([animated]);
    const saved = JSON.stringify(editor.getProjectData());

    expect(saved).toContain(ANIM_ATTR.in);
    expect(saved).toContain("rise");
    expect(saved).toContain("d:900,e:gentle");
  });

  it("adds no top-level key, so the closed data envelope still validates", () => {
    // `data` is closed by `additionalProperties: false` in three schemas at once,
    // and zod strips unknown keys *silently*. The check that matters is not that
    // a bare fixture is problem-free — it is that animating something introduces
    // no problem the same document did not already have.
    const plain = validateProject(headless([{ tagName: "div" }]).getProjectData());
    const withAnimation = validateProject(headless([animated]).getProjectData());

    expect(withAnimation).toEqual(plain);
    expect(withAnimation.some((problem) => problem.message.includes("anim"))).toBe(
      false,
    );
  });

  it("reaches the rendered page", () => {
    const { html } = renderProjectData(project([animated]) as never, {
      env: "production",
      plugins: [],
    });

    expect(html).toContain('data-anim-in="rise"');
    expect(html).toContain('data-anim-in-opts="d:900,e:gentle"');
  });

  it("travels with a block a designer sells", () => {
    const editor = headless([animated]);
    const fragment = serializeBlock(editor, firstChild(editor));
    expect(JSON.stringify(fragment.components)).toContain('"data-anim-in":"rise"');
  });
});

describe("writeAnimation", () => {
  it("writes only what is on, and removes what is off", () => {
    const editor = headless([{ tagName: "div" }]);
    const component = firstChild(editor);

    writeAnimation(component, {
      ...EMPTY_ANIMATION,
      trigger: "cover",
      in: { ...slotDefaults("in", "rise"), duration: 900 },
    });

    const attributes = component.getAttributes();
    expect(attributes[ANIM_ATTR.in]).toBe("rise");
    expect(attributes[ANIM_ATTR.inOpts]).toBe("d:900");
    expect(attributes[ANIM_ATTR.trigger]).toBe("cover");

    // Nothing is written for the slots and toggles that are off — and the check
    // is on the *keys*, not on `=== undefined`. Writing `{ key: undefined }`
    // passes a value check while leaving the key in the model, where
    // `ComponentView.updateAttributes` renders it into the canvas DOM as the
    // literal string "undefined". That shipped once; this is the guard.
    const keys = Object.keys(component.get("attributes") as object);
    expect(keys).not.toContain(ANIM_ATTR.loop);
    expect(keys).not.toContain(ANIM_ATTR.loopOpts);
    expect(keys).not.toContain(ANIM_ATTR.out);
    expect(keys).not.toContain(ANIM_ATTR.replay);
    expect(keys).not.toContain(ANIM_ATTR.stagger);
  });

  it("never leaves the string \"undefined\" in the markup", () => {
    const editor = headless([{ tagName: "div" }]);
    const component = firstChild(editor);

    writeAnimation(component, {
      ...EMPTY_ANIMATION,
      in: slotDefaults("in", "rise"),
      loop: slotDefaults("loop", "float"),
    });
    writeAnimation(component, { ...EMPTY_ANIMATION, in: slotDefaults("in", "fade") });

    expect(editor.getHtml()).not.toContain("undefined");
    expect(
      Object.keys(component.get("attributes") as object).sort(),
    ).toEqual([ANIM_ATTR.in, ANIM_ATTR.trigger].sort());
  });

  it("leaves a cleared component exactly as it started", () => {
    const editor = headless([{ tagName: "div", attributes: { class: "hero" } }]);
    const component = firstChild(editor);
    const before = JSON.stringify(component.getAttributes());

    writeAnimation(component, {
      ...EMPTY_ANIMATION,
      in: slotDefaults("in", "rise"),
      loop: slotDefaults("loop", "float"),
      replay: true,
    });
    // Clearing the slots but leaving `replay` on, which is the state the panel
    // is in after a designer removes each slot one at a time. `replay` says
    // nothing without something to replay, so it must not survive either.
    writeAnimation(component, { ...EMPTY_ANIMATION, replay: true });

    expect(JSON.stringify(component.getAttributes())).toBe(before);
    expect(Object.keys(component.get("attributes") as object)).not.toContain(
      ANIM_ATTR.replay,
    );
  });

  it("drops an opts attribute when the value returns to its default", () => {
    const editor = headless([{ tagName: "div" }]);
    const component = firstChild(editor);

    writeAnimation(component, {
      ...EMPTY_ANIMATION,
      in: { ...slotDefaults("in", "rise"), duration: 1500 },
    });
    expect(component.getAttributes()[ANIM_ATTR.inOpts]).toBe("d:1500");

    writeAnimation(component, { ...EMPTY_ANIMATION, in: slotDefaults("in", "rise") });
    expect(component.getAttributes()[ANIM_ATTR.inOpts]).toBeUndefined();
  });

  it("round-trips through readAnimation", () => {
    const editor = headless([{ tagName: "div" }]);
    const component = firstChild(editor);

    const config = {
      trigger: "cover" as const,
      in: { ...slotDefaults("in", "drift"), direction: "left" as const, delay: 300 },
      loop: { ...slotDefaults("loop", "breathe"), duration: 7000 },
      out: { ...slotDefaults("out", "sink"), distance: 40 },
      replay: true,
      stagger: 120,
    };

    writeAnimation(component, config);
    expect(readAnimation(component)).toEqual(config);
  });

  it("does not disturb a sibling data-variable resolver", () => {
    // `set('attributes', …)` on a node carrying a resolver replaces the resolver
    // with whatever it had evaluated to, permanently — see
    // `render/attribute-resolver.test.ts`. `writeAnimation` uses
    // addAttributes/removeAttributes precisely so it can never do that, and the
    // damage is only ever visible in the *saved* document.
    const dataSources = [
      { id: "content", records: [{ id: "values", eventDate: "2026-11-14T09:00" }] },
    ];
    const editor = grapesjs.init({
      headless: true,
      ...HEADLESS_RENDER_OPTIONS,
      dataSources,
      projectData: {
        dataSources,
        pages: [
          {
            frames: [
              {
                component: {
                  type: "wrapper",
                  components: [
                    {
                      tagName: "div",
                      attributes: {
                        "data-target-at": {
                          type: "data-variable",
                          path: "content.values.eventDate",
                          defaultValue: "",
                        },
                      },
                    },
                  ],
                },
              },
            ],
          },
        ],
      },
    } as never);

    const component = firstChild(editor);
    writeAnimation(component, { ...EMPTY_ANIMATION, in: slotDefaults("in", "fade") });

    const afterWrite = JSON.stringify(editor.getProjectData());
    expect(afterWrite).toContain("data-variable");
    expect(afterWrite).not.toContain('"data-target-at":"2026-11-14T09:00"');
    expect(afterWrite).toContain('"data-anim-in":"fade"');

    // Clearing is the path that actually broke it: `removeAttributes` reads the
    // previous attributes through `getAttributes()`, which evaluates resolvers,
    // and writes the literals back. `writeAnimation` clears with `undefined`
    // through `addAttributes` instead, which restores the resolver.
    writeAnimation(component, EMPTY_ANIMATION);

    const afterClear = JSON.stringify(editor.getProjectData());
    expect(afterClear).toContain("data-variable");
    expect(afterClear).not.toContain('"data-target-at":"2026-11-14T09:00"');
    expect(afterClear).not.toContain("data-anim-in");
  });
});

describe("a repeat", () => {
  const repeatProject = withRepeatCounts(
    project([
      {
        type: "srg-comp-repeat-1",
        attributes: { [ANIM_ATTR.stagger]: "80" },
        components: [
          {
            type: "data-collection-item",
            attributes: { [ANIM_ATTR.in]: "rise" },
            components: [{ type: "textnode", content: "Row" }],
          },
        ],
      },
    ]) as never,
  );

  it("carries the animation onto every rendered row", () => {
    const { html } = renderProjectData(repeatProject as never, {
      env: "production",
      plugins: [PluginRepeat],
    });

    // Rows are symbol clones sharing one `attributes` object — which is exactly
    // why stagger is computed from DOM index at runtime and not authored per row.
    expect(html.match(/data-anim-in="rise"/g)?.length).toBe(3);
    expect(html).toContain('data-anim-stagger="80"');
  });

  it("keeps the injected script byte-identical through withUniqueIds", () => {
    const { html } = renderProjectData(repeatProject as never, {
      env: "production",
      plugins: [PluginRepeat],
    });
    const assets = collectAnimationAssets(html)!;

    // `withUniqueIds` rewrites duplicate ids in the rendered string. It skips
    // raw text spans, so the runtime — which is emitted alongside — must come
    // through untouched, ids and all.
    expect(withUniqueIds(assets.script).html).toBe(assets.script);
  });

  it("registers the plugin for production, not just the canvas", () => {
    // A plugin that forgets `production` silently no-ops on the published page.
    expect(PluginRepeat.environments).toContain("production");
    expect(GjsPluginRepeat).toBeTypeOf("function");
  });
});
