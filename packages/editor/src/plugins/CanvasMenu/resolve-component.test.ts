import { describe, expect, it } from "vitest";
import grapesjs from "grapesjs";

import { HEADLESS_RENDER_OPTIONS } from "../../components/Editor/constants/default-options";
import {
  componentAtNode,
  editingComponentAt,
  isEditingAt,
} from "./resolve-component";
import { frameToScreen } from "./frame-to-screen";

/**
 * Fakes rather than a live canvas, the shape `drill.test.ts` uses: there is no
 * frame in a headless editor, so the only way to exercise the climb is to build
 * the two things it reads — a node chain and a lookup.
 */
type Node = {
  nodeType: number;
  parentNode: Node | null;
  owner?: Cmp;
  contains?: (n: unknown) => boolean;
};
type Cmp = { name: string; type?: string; parentCmp?: Cmp };

const el = (owner?: Cmp, parentNode: Node | null = null): Node => ({
  nodeType: 1,
  parentNode,
  owner,
});

const cmp = (name: string, type?: string, parentCmp?: Cmp): Cmp => ({
  name,
  type,
  parentCmp,
});

/** An editor that answers only what `componentAtNode` asks of it. */
const editorWith = (getEditing?: () => unknown) => ({
  Utils: {
    helpers: {
      getComponentModel: (node?: unknown) => {
        const found = (node as Node | undefined)?.owner;
        if (!found) return undefined;
        return {
          ...found,
          get: (key: string) => (key === "type" ? found.type : undefined),
          parent: () => {
            const parent = found.parentCmp;
            return parent && { ...parent, get: () => parent.type };
          },
        };
      },
    },
  },
  getEditing,
});

describe("componentAtNode", () => {
  it("answers with the component that owns the node", () => {
    const heading = cmp("heading");

    expect(componentAtNode<Cmp>(editorWith(), el(heading))).toMatchObject({
      name: "heading",
    });
  });

  it("climbs through markup no component owns", () => {
    // A `text` component's inner `<b>`/`<span>` belong to no component of their
    // own, so a right-click on a bold word has to reach the text that owns it.
    const text = cmp("text");
    const owned = el(text);
    const span = el(undefined, owned);
    const bold = el(undefined, span);

    expect(componentAtNode<Cmp>(editorWith(), bold)).toMatchObject({
      name: "text",
    });
  });

  it("gives up at the document rather than looping", () => {
    const doc: Node = { nodeType: 9, parentNode: null };
    const orphan = el(undefined, doc);

    expect(componentAtNode(editorWith(), orphan)).toBeUndefined();
  });

  it("demotes a textnode to its parent", () => {
    // A textnode has no toolbar, no lock and nothing to wrap — every item in a
    // menu built for it would be a refusal.
    const text = cmp("text");
    const node = cmp("textnode", "textnode", text);

    expect(componentAtNode<Cmp>(editorWith(), el(node))).toMatchObject({
      name: "text",
    });
  });

  it("returns nothing when the helper is missing, rather than throwing", () => {
    // The failure mode that matters: `undefined` means "let the browser's own
    // menu happen", a thrown TypeError inside a `contextmenu` handler does not.
    expect(componentAtNode({}, el(cmp("heading")))).toBeUndefined();
    expect(componentAtNode({ Utils: {} }, el(cmp("heading")))).toBeUndefined();
  });

  it("still finds core's lookup where it lives", () => {
    // The contract pin. Everything above is fakes; this is the one assertion
    // that fails loudly if a GrapesJS upgrade moves the helper.
    const editor = grapesjs.init({
      headless: true,
      ...HEADLESS_RENDER_OPTIONS,
    } as never);

    expect(typeof editor.Utils.helpers.getComponentModel).toBe("function");
  });
});

describe("editingComponentAt", () => {
  const editing = (element: Node | undefined) =>
    editorWith(() => ({ getEl: () => element }));

  it("answers when the node is inside the text being edited", () => {
    const inner = el();
    const host: Node = {
      nodeType: 1,
      parentNode: null,
      contains: (n) => n === inner,
    };

    expect(editingComponentAt(editing(host), inner)).toBeDefined();
    expect(editingComponentAt(editing(host), host)).toBeDefined();
  });

  it("answers nothing for a node outside it", () => {
    // The case a truthiness check on `getEditing()` gets wrong: `disableEditing`
    // is async, so a right-click elsewhere still sees the old component for one
    // task, and the menu would be suppressed everywhere.
    const elsewhere = el();
    const host: Node = { nodeType: 1, parentNode: null, contains: () => false };

    expect(editingComponentAt(editing(host), elsewhere)).toBeUndefined();
  });

  it("answers nothing when nothing is being edited", () => {
    expect(editingComponentAt(editorWith(), el())).toBeUndefined();
    expect(editingComponentAt(editing(undefined), el())).toBeUndefined();
  });

  it("ignores a text node's element, which has no `contains`", () => {
    const textEl: Node = { nodeType: 3, parentNode: null };

    expect(editingComponentAt(editing(textEl), el())).toBeUndefined();
  });
});

describe("isEditingAt", () => {
  it("answers from the DOM, which is what the browser itself reads", () => {
    // The case the model gets wrong: `disableEditing` is async, so by the time
    // `contextmenu` fires after the right-button mousedown, `getEditing()` can
    // already be cleared while the text is still editable.
    const inEditable = {
      nodeType: 1,
      parentNode: null,
      closest: (selector: string) =>
        selector === '[contenteditable="true"]' ? {} : null,
    };

    expect(isEditingAt(editorWith(), inEditable)).toBe(true);
  });

  it("still falls back to the component being edited", () => {
    const inner = el();
    const host: Node = {
      nodeType: 1,
      parentNode: null,
      contains: (n) => n === inner,
    };

    expect(
      isEditingAt(
        editorWith(() => ({ getEl: () => host })),
        inner,
      ),
    ).toBe(true);
  });

  it("says no for ordinary markup", () => {
    expect(isEditingAt(editorWith(), el())).toBe(false);
  });
});

describe("frameToScreen", () => {
  it("offsets by the frame's position at 1:1", () => {
    expect(
      frameToScreen({ left: 100, top: 50, width: 390 }, 390, 10, 20),
    ).toEqual({ x: 110, y: 70 });
  });

  it("scales by the measured rect, which is how zoom and pan arrive", () => {
    // A 390px Mobile frame fitted to 234px is drawn at 0.6 — the out-of-the-box
    // case, not an edge case.
    expect(
      frameToScreen({ left: 100, top: 50, width: 234 }, 390, 100, 200),
    ).toEqual({ x: 160, y: 170 });
  });

  it("falls back to the given scale before layout has happened", () => {
    expect(
      frameToScreen({ left: 0, top: 0, width: 0 }, 0, 100, 100, 0.5),
    ).toEqual({ x: 50, y: 50 });
  });

  it("survives a frame panned off the left edge", () => {
    expect(
      frameToScreen({ left: -40, top: -10, width: 390 }, 390, 50, 30),
    ).toEqual({ x: 10, y: 20 });
  });
});
