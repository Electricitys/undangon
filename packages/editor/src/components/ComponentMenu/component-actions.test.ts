import { beforeEach, describe, expect, it } from "vitest";
import grapesjs, { type Component, type Editor } from "grapesjs";

import { HEADLESS_RENDER_OPTIONS } from "../Editor/constants/default-options";
import { lockDefinitions, SRG_GROUP_PROP } from "../../blocks/lock";
import { DATA_COLLECTION_ITEM_TYPE } from "../../blocks/collection-item";
import { GjsPluginBox } from "../../plugins/Box/grapesjs-plugin";
import { componentActions, lockTargetOf } from "./component-actions";

/**
 * The context menu's refusals, against a real editor — because each one is a
 * claim about a *live* component's flags, and the flags are set by three
 * different mechanisms (a type definition, `lockDefinitions`, GrapesJS' own
 * defaults) that all have to agree.
 *
 * Headless, with the same `styleManager: { custom: true }` `box.test.ts`
 * explains: selecting a component in a headless editor otherwise walks into
 * GrapesJS' default style sectors and throws for reasons unrelated to any of
 * this.
 */
const headless = (): Editor =>
  grapesjs.init({
    headless: true,
    ...HEADLESS_RENDER_OPTIONS,
    styleManager: { custom: true, sectors: [] },
    plugins: [GjsPluginBox],
  } as never);

const wrapper = (editor: Editor) =>
  editor.Pages.getSelected()!.getMainComponent();

/**
 * A section that behaves like one thing — what every invitation block is.
 *
 * Text is a `textnode` **definition**, never an HTML string: a string goes
 * through `DOMParser`, which does not exist in Node, so it would throw here for
 * the same reason it 500s a published page (ADR 0007).
 */
const dropBlock = (editor: Editor): Component => {
  const [block] = wrapper(editor).append({
    tagName: "section",
    [SRG_GROUP_PROP]: true,
    // `lockDefinitions` over the *children*, which is how every real block
    // plugin does it: `lockOne` returns a group boundary untouched, so a block
    // keeps its own mobility while its internals lose theirs.
    components: lockDefinitions([
      {
        tagName: "h1",
        components: [{ type: "textnode", content: "Ayu & Budi" }],
      },
      {
        tagName: "p",
        components: [{ type: "textnode", content: "14 November" }],
      },
    ]),
  } as never);
  return block!;
};

describe("componentActions", () => {
  let editor: Editor;

  beforeEach(() => {
    editor = headless();
  });

  it("offers the page wrapper nothing that would act on it", () => {
    // There is nothing above the page to wrap into, nothing to duplicate it
    // beside, and "save the whole page as a block" is what a template already is.
    const actions = componentActions(editor, wrapper(editor));

    expect(actions).toMatchObject({
      isBlock: false,
      canDrill: false,
      canWrap: false,
      canDuplicate: false,
      canDelete: false,
      canSaveAsBlock: false,
      // Hiding the page is not "hide this element", it is "publish a blank
      // invitation": `visible` writes `display: none` into the saved project.
      canHide: false,
    });
  });

  it("offers an ordinary component everything", () => {
    const [heading] = wrapper(editor).append({
      tagName: "h1",
      components: [{ type: "textnode", content: "Ayu & Budi" }],
    } as never);

    expect(componentActions(editor, heading!)).toMatchObject({
      isBlock: false,
      canDrill: false,
      canWrap: true,
      canDuplicate: true,
      canDelete: true,
      canSaveAsBlock: true,
    });
  });

  it("reads a block as a block, with internals to look inside", () => {
    const actions = componentActions(editor, dropBlock(editor));

    expect(actions.isBlock).toBe(true);
    expect(actions.canDrill).toBe(true);
    // A whole locked block is still movable, duplicable and removable — the lock
    // is on its *internals*. Wrapping one restructures nothing inside it.
    expect(actions.canWrap).toBe(true);
    expect(actions.canDuplicate).toBe(true);
    expect(actions.canDelete).toBe(true);
  });

  it("offers a locked block's internals nothing structural", () => {
    const heading = dropBlock(editor).components().at(0)!;

    // `LOCK_PROPS` is `{ draggable: false, removable: false, copyable: false }`,
    // and each of the three is read here rather than re-derived: this is the
    // menu's half of "a customer retyping a line cannot drag it out of a block".
    expect(componentActions(editor, heading)).toMatchObject({
      canWrap: false,
      canDuplicate: false,
      canDelete: false,
    });
    // Selling it, however, is fine — and so is renaming it, which is why Rename
    // is the one item with no condition on it at all.
    expect(componentActions(editor, heading).canSaveAsBlock).toBe(true);
  });

  it("never offers to delete a repeat's template item", () => {
    // The one that is unrecoverable: a collection holds exactly one item, and
    // losing it kills the block permanently — ADR 0014.
    const [collection] = wrapper(editor).append({
      type: "data-collection",
      components: [{ type: DATA_COLLECTION_ITEM_TYPE }],
    } as never);
    const item = collection!.components().at(0)!;

    expect(item.get("type")).toBe(DATA_COLLECTION_ITEM_TYPE);
    expect(componentActions(editor, item).canDelete).toBe(false);
  });

  it("does not call an empty block drillable", () => {
    const [empty] = wrapper(editor).append({
      tagName: "section",
      [SRG_GROUP_PROP]: true,
    } as never);

    expect(componentActions(editor, empty!).isBlock).toBe(true);
    expect(componentActions(editor, empty!).canDrill).toBe(false);
  });
});

describe("lockTargetOf", () => {
  it("resolves upward, so the key is offered where the lock is felt", () => {
    const editor = headless();
    const block = dropBlock(editor);
    const heading = block.components().at(0)!;

    // Right-clicking the heading you have just found you cannot move offers the
    // lock on the block holding it — the same rule `core:toggle-block-lock` uses.
    expect(lockTargetOf(heading)).toBe(block);
    expect(lockTargetOf(block)).toBe(block);
  });

  it("is null outside a block, where there is no lock to undo", () => {
    const editor = headless();
    const [heading] = wrapper(editor).append({ tagName: "h1" } as never);

    expect(lockTargetOf(heading!)).toBe(null);
  });
});
