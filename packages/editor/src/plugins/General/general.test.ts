import { beforeEach, describe, expect, it } from "vitest";
import grapesjs, { type Component, type Editor } from "grapesjs";
import { HEADLESS_RENDER_OPTIONS } from "../../components/Editor/constants/default-options";
import { EDITOR_DEVICES } from "../../components/Editor/constants/devices";
import { SRG_GROUP_PROP } from "../../blocks/lock";
import { GjsGeneralPlugin, DUPLICATE_COMMAND } from "./grapesjs-plugin";

const headless = (): Editor =>
  grapesjs.init({
    headless: true,
    ...HEADLESS_RENDER_OPTIONS,
    // See `box.test.ts`: without `custom` a selection sends a headless editor
    // looking for style sectors it never built.
    styleManager: { custom: true, sectors: [] },
    deviceManager: { devices: EDITOR_DEVICES },
    plugins: [GjsGeneralPlugin],
  } as never);

const wrapper = (editor: Editor) =>
  editor.Pages.getSelected()!.getMainComponent();

/**
 * Run the gate the way `CommandAbstract.callRun` does, without running
 * `tlb-move` itself — which needs component *views* and so cannot exist in a
 * headless editor. The contract being exercised is pinned separately below.
 */
const gate = (editor: Editor, options: Record<string, unknown>) => {
  editor.trigger("command:run:before:tlb-move", { options });
  return options;
};

describe("the contract the drag gate is built on", () => {
  /**
   * ⚠️ A canary, in the spirit of `drill.test.ts`' `CanMoveReason` pin.
   *
   * The whole gate rests on two undocumented behaviours of
   * `CommandAbstract.callRun`: it triggers `command:run:before:<id>` with the
   * **same** options object it then passes to `run`, and it returns early when
   * that object has grown `abort`. Neither is public API. If an upgrade changes
   * either, the gate stops promoting and stops protecting — silently — and this
   * is what says so.
   */
  it("hands the before-hook a mutable options object, and honours abort", () => {
    const editor = headless();
    const ran: Record<string, unknown>[] = [];

    editor.Commands.add("canary:probe", {
      noStop: true,
      run: (_em, _sender, options: Record<string, unknown>) => {
        ran.push(options);
      },
    });

    editor.on("command:run:before:canary:probe", ({ options }) => {
      options.injected = "yes";
    });
    editor.runCommand("canary:probe", { original: 1 });

    expect(ran).toHaveLength(1);
    expect(ran[0]).toMatchObject({ original: 1, injected: "yes" });

    editor.on("command:run:before:canary:probe", ({ options }) => {
      options.abort = true;
    });
    editor.runCommand("canary:probe", {});

    // Still one: the second run was aborted before `run` was reached.
    expect(ran).toHaveLength(1);
  });
});

describe("the drag gate", () => {
  let editor: Editor;
  let block: Component;
  let inner: Component;
  let loose: Component;

  beforeEach(() => {
    editor = headless();
    const root = wrapper(editor);
    block = (root.append({
      tagName: "section",
      [SRG_GROUP_PROP]: true,
      components: [{ tagName: "h1" }],
    }) as Component[])[0]!;
    inner = block.components().at(0)!;
    loose = (root.append({ tagName: "div" }) as Component[])[0]!;
  });

  /**
   * The heading in the cover block. Dragging it used to do nothing at all —
   * `LOCK_PROPS` sets `draggable: false` and `tlb-move` refuses — so promoting it
   * turns a silent refusal into the move the gesture obviously meant.
   */
  it("promotes a drag inside a block to the block", () => {
    expect(gate(editor, { target: inner }).target).toBe(block);
  });

  it("promotes the array form the same way", () => {
    expect(gate(editor, { target: [inner] }).target).toBe(block);
  });

  it("leaves the block itself alone", () => {
    expect(gate(editor, { target: block }).target).toBe(block);
  });

  it("leaves a component outside any block alone", () => {
    // Unchanged, i.e. still the component that was handed in — not rewritten to
    // some ancestor just because the gate ran.
    expect(gate(editor, { target: loose }).target).toBe(loose);
  });

  /**
   * The accidental-drag fix. `ComponentView` stamps `draggable="true"` on every
   * element and binds `dragstart`, while selection happens on `click` — which
   * fires *after* it. So a drag could begin on something never selected.
   */
  it("aborts a dragstart on an unselected component", () => {
    editor.select(undefined as never);
    const options = gate(editor, {
      target: loose,
      event: { type: "dragstart" },
    });
    expect(options.abort).toBe(true);
  });

  /**
   * Selecting the target on abort was tried and removed: a drag ends with a click
   * whose target is the common ancestor of the mousedown and the mouseup, so the
   * browser re-selects an ancestor a moment later anyway. The gate's guarantee is
   * that nothing *moves*, and it leaves selection alone.
   */
  it("does not touch the selection when it aborts", () => {
    editor.select(block);
    gate(editor, { target: loose, event: { type: "dragstart" } });
    expect(editor.getSelectedAll()).toContain(block);
    expect(editor.getSelectedAll()).not.toContain(loose);
  });

  it("allows a dragstart on the current selection", () => {
    editor.select(loose);
    const options = gate(editor, {
      target: loose,
      event: { type: "dragstart" },
    });
    expect(options.abort).toBeUndefined();
  });

  /**
   * The selection handle synthesises a plain `{ clientX, clientY }` rather than a
   * `dragstart`, precisely so it is not caught here: the bubble only exists on
   * the current selection, so it has already passed the test this rule enforces.
   */
  it("does not abort a gesture that is not a dragstart", () => {
    editor.select(undefined as never);
    const options = gate(editor, {
      target: loose,
      event: { clientX: 10, clientY: 10 },
    });
    expect(options.abort).toBeUndefined();
  });

  /** Promotion decides what the abort is measured against. */
  it("judges selection against the promoted target", () => {
    editor.select(block);
    const options = gate(editor, {
      target: inner,
      event: { type: "dragstart" },
    });
    expect(options.target).toBe(block);
    expect(options.abort).toBeUndefined();
  });

  it("writes nothing to the document", () => {
    const before = JSON.stringify(editor.getProjectData());
    editor.select(loose);
    gate(editor, { target: inner, event: { type: "dragstart" } });
    expect(JSON.stringify(editor.getProjectData())).toBe(before);
  });
});

describe("the keymap gate and the browser", () => {
  /**
   * ## What was actually wrong, after a wrong first answer
   *
   * The report was Ctrl+D opening the browser's bookmark dialog instead of
   * duplicating. My first diagnosis was that GrapesJS' `Canvas.isInputFocused()`
   * blocks every keymap whenever anything is focused — and **that was wrong**, in a
   * way worth recording because it looked airtight from the source:
   *
   * ```js
   * const toIgnore = ['body', ...config.notTextable];
   * ```
   *
   * `notTextable` defaults to `['button', 'a', 'input[type=checkbox]',
   * 'input[type=radio]']`, so a focused button is already exempt. Measured in the
   * running editor, `isInputFocused()` returned `false` after load, after a canvas
   * click **and** after a panel-button click — the gate allows the shortcut in
   * every state I could reach, and disabling my "fix" changed no test.
   *
   * What survives is narrower and real: the `preventDefault` for a browser-owned
   * combo lives *inside* that gate, in a bubble-phase listener. So it is
   * conditional on a focus test we do not control and does not cover — a
   * `<div tabindex>`, a `[role=menuitem]`, a Layers row are all outside
   * `notTextable`. `plugins/General` therefore claims Ctrl/⌘+D in the **capture**
   * phase, unconditionally, on both documents.
   *
   * And the bare letters are removed, which the same measurement justifies from the
   * other direction: the gate says `false`, so `a`/`s`/`d`/`w` are live in ordinary
   * use rather than harmlessly dead.
   */
  it("keeps the two shortcuts this repo owns", () => {
    const editor = headless();
    const keymaps = editor.Keymaps.getAll() as Record<string, unknown>;

    expect(keymaps["srg:duplicate"]).toBeTruthy();
    expect(keymaps["srg:select-parent"]).toBeTruthy();
  });

  /**
   * `Keymaps.add` begins `pk && this.remove(id)` and `onLoad` installs the default
   * set **after** plugins initialise — so a repo keymap registered under a
   * default's id is silently removed when the default arrives. Hence the `srg:`
   * prefix, and hence `remove("core:component-exit")` being the right way to disown
   * a *GrapesJS* binding.
   */
  it("registers nothing under a core id", () => {
    const editor = headless();
    const ids = Object.keys(editor.Keymaps.getAll() as Record<string, unknown>);

    expect(ids.length).toBeGreaterThan(0);
    ids.forEach((id) => expect(id.startsWith("core:")).toBe(false));
  });

  /**
   * ⚠️ **Removing the bare letters cannot be asserted here.**
   * `KeymapsModule.onLoad` returns early when `em.isHeadless`, so the defaults are
   * never installed in this editor and there is nothing to remove. The removal is
   * covered in `apps/web/tests/e2e/selection-handle.e2e.spec.ts`, in a browser.
   */
  it("does not throw when disowning a binding that was never installed", () => {
    // The headless path through the same code, so a typo in an id still fails
    // here rather than only in the browser.
    expect(() => headless()).not.toThrow();
  });
});

describe("duplicate", () => {
  let editor: Editor;

  beforeEach(() => {
    editor = headless();
  });

  const countChildren = () => wrapper(editor).components().length;

  it("copies the selection in beside it", () => {
    const target = (wrapper(editor).append({ tagName: "div" }) as Component[])[0]!;
    editor.runCommand(DUPLICATE_COMMAND, { component: target });
    expect(countChildren()).toBe(2);
  });

  /**
   * "Except locked components", without a second rule to keep in step:
   * `componentActions().canDuplicate` reads `copyable`, and `LOCK_PROPS` sets it
   * `false` across a locked block's internals. A repeat's template item and the
   * page wrapper are covered by the same read.
   */
  it("refuses a component that is not copyable", () => {
    const target = (wrapper(editor).append({
      tagName: "div",
      copyable: false,
    }) as Component[])[0]!;
    editor.runCommand(DUPLICATE_COMMAND, { component: target });
    expect(countChildren()).toBe(1);
  });

  it("refuses the page wrapper", () => {
    editor.runCommand(DUPLICATE_COMMAND, { component: wrapper(editor) });
    expect(countChildren()).toBe(0);
  });

  /**
   * The reason a duplicate is safe under `componentFirst`, where every Style
   * Manager edit is a `#<id>` rule: `Component.clone()` copies each of those onto
   * the new id, and `CssComposer.getRules` matches on the selector across the
   * whole collection — so the tablet rule travels too. Without that, duplicating
   * a freely-positioned element would produce an unstyled copy stacked at the
   * origin.
   */
  it("carries the id-keyed styling, including per-device rules", () => {
    const target = (wrapper(editor).append({ tagName: "div" }) as Component[])[0]!;
    editor.setDevice("mobile");
    target.addStyle({ position: "absolute", left: "10%" });
    editor.setDevice("tablet");
    target.addStyle({ left: "30%" });

    editor.runCommand(DUPLICATE_COMMAND, { component: target });

    const copy = wrapper(editor).components().at(1);
    expect(copy.getId()).not.toBe(target.getId());

    const css = editor.getCss({ keepUnusedStyles: true }) ?? "";
    expect(css.match(/left:10%/g)).toHaveLength(2);
    expect(css.match(/left:30%/g)).toHaveLength(2);
    expect(css).toContain("(min-width: 768px)");
  });

  /** Neither the gate nor the command may leave editor-only props behind. */
  it("leaves no dmode, toolbar or delegate in the saved project", () => {
    const target = (wrapper(editor).append({ tagName: "div" }) as Component[])[0]!;
    editor.runCommand(DUPLICATE_COMMAND, { component: target });

    const saved = JSON.stringify(editor.getProjectData());
    for (const key of ["dmode", "toolbar", "delegate"]) {
      expect(saved).not.toContain(key);
    }
  });
});
