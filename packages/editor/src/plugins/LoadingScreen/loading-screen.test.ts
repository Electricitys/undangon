import { beforeEach, describe, expect, it } from "vitest";
import grapesjs, { type Component, type Editor } from "grapesjs";
import {
  DEFAULT_EDITOR_OPTIONS,
  HEADLESS_RENDER_OPTIONS,
} from "../../components/Editor/constants/default-options";
import { RUNTIME_BLOCK_TYPES } from "../../spec/component-types";
import { collectLoaderAssets } from "../../loader/collect";
import {
  DIALOG_CLASS,
  LOADER_ATTR,
  LOADER_DEFAULTS,
  LOADER_OPTS_ATTR,
  LOADER_PREVIEW_ATTR,
} from "../../loader/vocabulary";
import { OVERLAY_Z } from "../../overlay/layers";
import { LOADER_CANVAS_CSS } from "./loader-canvas-css";
import { GjsPluginLoadingScreen, LOADER_TYPE } from "./grapesjs-plugin";

const headless = (projectData?: Record<string, unknown>): Editor =>
  grapesjs.init({
    headless: true,
    ...HEADLESS_RENDER_OPTIONS,
    plugins: [GjsPluginLoadingScreen],
    ...(projectData ? { projectData } : {}),
  } as never);

const dropLoader = (editor: Editor, props: Record<string, unknown> = {}) => {
  const wrapper = editor.Pages.getSelected()!.getMainComponent();
  const [loader] = wrapper.append({ type: LOADER_TYPE, ...props });
  return loader!;
};

const attrs = (component: Component) => component.getAttributes();

describe("srg-comp-loader-1", () => {
  let editor: Editor;

  beforeEach(() => {
    editor = headless();
  });

  it("drops as an overlay that a published page can find", () => {
    const loader = dropLoader(editor);

    expect(attrs(loader)[LOADER_ATTR]).toBe("");
    expect(loader.getClasses()).toContain("srg-loader");
    // Opaque by default, so it covers what it is meant to cover.
    expect(loader.getClasses()).toContain("bg-white");
  });

  /**
   * The contract with the animation runtime. Its gate is `.srg-dialog` plus
   * `data-open="true"`, watched subtree-wide — so carrying both means entrances
   * do not burn unseen behind the splash, with no change to that serialized
   * runtime at all. Break this and the failure is invisible: the page still
   * renders, the animations simply already happened.
   */
  it("speaks the cover contract the animation gate reads", () => {
    const loader = dropLoader(editor);

    expect(loader.getClasses()).toContain(DIALOG_CLASS);
    expect(attrs(loader)["data-open"]).toBe("true");

    const html = editor.getHtml({ asDocument: false });
    expect(html).toContain(DIALOG_CLASS);
    expect(html).toContain('data-open="true"');
  });

  it("stores nothing when every option is default", () => {
    const loader = dropLoader(editor);
    expect(attrs(loader)[LOADER_OPTS_ATTR]).toBeUndefined();
    expect(editor.getHtml({ asDocument: false })).not.toContain(LOADER_OPTS_ATTR);
  });

  it("encodes only the options a designer changed", () => {
    const loader = dropLoader(editor);

    loader.set("fade", 200);
    expect(attrs(loader)[LOADER_OPTS_ATTR]).toBe("fade:200");

    loader.set("min", 0);
    expect(attrs(loader)[LOADER_OPTS_ATTR]).toBe("min:0,fade:200");

    // Back to default, and the attribute goes away again rather than lingering
    // as a no-op the next reader has to interpret.
    loader.set("fade", LOADER_DEFAULTS.fade);
    expect(attrs(loader)[LOADER_OPTS_ATTR]).toBe("min:0");
    loader.set("min", LOADER_DEFAULTS.min);
    expect(attrs(loader)[LOADER_OPTS_ATTR]).toBeUndefined();
  });

  it("clamps a trait rather than publishing an unusable timeout", () => {
    const loader = dropLoader(editor);

    loader.set("timeout", 999_999);
    expect(attrs(loader)[LOADER_OPTS_ATTR]).toBe("timeout:12000");

    loader.set("timeout", "abc");
    expect(attrs(loader)[LOADER_OPTS_ATTR]).toBeUndefined();
  });

  it("reconciles the one-line generator form", () => {
    const loader = dropLoader(editor, { min: 1500, timeout: 5000 });
    expect(attrs(loader)[LOADER_OPTS_ATTR]).toBe("min:1500,timeout:5000");
  });

  it("keeps its splash content editable while locking the frame", () => {
    const loader = dropLoader(editor);
    const slot = loader.components().at(0)!;

    // The section is one thing in Layers and moves as one thing…
    expect(loader.get("srgGroup")).toBe(true);
    expect(loader.get("droppable")).toBe(false);
    // …but the inside is a slot a designer fills.
    expect(slot.get("droppable")).toBe(true);
  });

  it("survives a project-data round trip", () => {
    const loader = dropLoader(editor, { fade: 250 });
    loader.components().at(0)!.append({ tagName: "p", content: "Mohon tunggu" });

    const reloaded = headless(editor.getProjectData() as Record<string, unknown>);
    const restored = reloaded.Pages.getSelected()!
      .getMainComponent()
      .components()
      .at(0)!;

    expect(restored.get("type")).toBe(LOADER_TYPE);
    expect(attrs(restored)[LOADER_OPTS_ATTR]).toBe("fade:250");
    expect(reloaded.getHtml({ asDocument: false })).toContain("Mohon tunggu");
  });

  /**
   * The end-to-end property: what the editor saves is what the collector finds.
   * Asserted against real `getHtml()` output rather than a hand-written string,
   * because the marker is an attribute GrapesJS is free to serialize its own way.
   */
  it("is discoverable by the collector from its own rendered markup", () => {
    dropLoader(editor);
    const html = editor.getHtml({ asDocument: false });

    const assets = collectLoaderAssets(html);
    expect(assets).not.toBeNull();
    expect(assets!.css).toContain("srg-loader-failsafe");
  });

  it("is registered as renderable, so it cannot degrade to a bare section", () => {
    expect(RUNTIME_BLOCK_TYPES).toContain(LOADER_TYPE);
  });

  /** The absence that guarantees the canvas sheet cannot reach a published page. */
  it("keeps the canvas stylesheet out of the headless render options", () => {
    expect(HEADLESS_RENDER_OPTIONS.canvasCss).toBeUndefined();
    expect(DEFAULT_EDITOR_OPTIONS.canvasCss).toContain(LOADER_CANVAS_CSS);
  });

  /**
   * A pinned overlay would cover the whole frame permanently, so the default has
   * to be unpinned — otherwise a designer can edit the splash and nothing else.
   */
  it("unpins the overlay in the canvas so it can be designed", () => {
    expect(LOADER_CANVAS_CSS).toContain(
      `[${LOADER_ATTR}]:not([${LOADER_PREVIEW_ATTR}])`,
    );
    expect(LOADER_CANVAS_CSS).toContain("position: relative !important");
    expect(LOADER_CANVAS_CSS).toContain("animation: none !important");
  });

  /**
   * The other half: a designer who asks for it gets the overlay back where it
   * will actually be, which is the only way to judge a scrim or a translucency.
   */
  it("pins it again behind the preview attribute", () => {
    expect(LOADER_CANVAS_CSS).toContain(
      `[${LOADER_ATTR}][${LOADER_PREVIEW_ATTR}]`,
    );
    expect(LOADER_CANVAS_CSS).toContain("position: fixed !important");
    expect(LOADER_CANVAS_CSS).toContain(
      `z-index: ${OVERLAY_Z.loader} !important`,
    );
  });

  it("ships the preview switched off, so saved documents open unchanged", () => {
    const loader = dropLoader(editor);
    expect(loader.get("previewOverlay")).toBeFalsy();
  });

  /**
   * The property that makes this an *editor* affordance rather than a feature:
   * the preview is stamped onto the DOM by `preview-plugin.ts` and must never
   * reach the model — not the published HTML, not the saved project, not the
   * undo stack.
   */
  it("keeps the preview marker out of the published markup", () => {
    const loader = dropLoader(editor);
    loader.set("previewOverlay", true);

    const html = editor.getHtml({ asDocument: false });
    expect(html).not.toContain(LOADER_PREVIEW_ATTR);
    expect(JSON.stringify(editor.getProjectData())).not.toContain(
      LOADER_PREVIEW_ATTR,
    );
  });
});
