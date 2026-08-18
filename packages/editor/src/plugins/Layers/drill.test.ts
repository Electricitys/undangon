import { describe, expect, it } from "vitest";
import grapesjs, { type Editor } from "grapesjs";

import { HEADLESS_RENDER_OPTIONS } from "../../components/Editor/constants/default-options";
import { SRG_GROUP_PROP } from "../../blocks/lock";
import {
  drilledAncestor,
  isDrilled,
  isRevealed,
  LAYER_DRILL_EVENT,
  resetDrill,
  revealAncestors,
  setDrilled,
  setRevealed,
  toggleDrilled,
  undrillOutside,
} from "./drill";

type Fake = {
  props: Record<string, unknown>;
  get: (key: string) => unknown;
  getId: () => string;
  parent: () => Fake | undefined;
  components: () => Fake[];
};

/**
 * A stand-in for a live GrapesJS component — the same shape `lock.test.ts` uses,
 * plus the `getId` this module keys on.
 */
const cmp = (
  id: string,
  props: Record<string, unknown> = {},
  children: Fake[] = [],
): Fake => {
  const node: Fake = {
    props,
    get: (key) => node.props[key],
    getId: () => id,
    parent: () => node.props.__parent as Fake | undefined,
    components: () => children,
  };
  for (const child of children) child.props.__parent = node;
  return node;
};

const block = (id: string, children: Fake[] = []) =>
  cmp(id, { [SRG_GROUP_PROP]: true }, children);

/** Just the event bus, which is all this module asks of an editor. */
const bus = () => {
  const events: string[] = [];
  return {
    events,
    trigger: (event: string) => {
      events.push(event);
    },
  };
};

describe("reveal", () => {
  it("round-trips one component without touching its neighbours", () => {
    const editor = bus();
    const a = block("a");
    const b = block("b");

    expect(isRevealed(editor, a)).toBe(false);
    setRevealed(editor, a, true);
    expect(isRevealed(editor, a)).toBe(true);
    expect(isRevealed(editor, b)).toBe(false);

    setRevealed(editor, a, false);
    expect(isRevealed(editor, a)).toBe(false);
  });

  it("notifies once per real change and never for a no-op", () => {
    const editor = bus();
    const a = block("a");

    setRevealed(editor, a, true);
    setRevealed(editor, a, true);
    expect(editor.events).toEqual([LAYER_DRILL_EVENT]);
  });

  it("keeps two editors' state apart", () => {
    const one = bus();
    const two = bus();
    const a = block("a");

    setRevealed(one, a, true);
    expect(isRevealed(one, a)).toBe(true);
    expect(isRevealed(two, a)).toBe(false);
  });
});

describe("revealAncestors", () => {
  /** field → Rekening (block) → wrapper div → Kado Digital (block) */
  const nested = () => {
    const field = cmp("field", { name: "Guest name" });
    const card = block("card", [field]);
    const wrapper = cmp("wrapper", {}, [card]);
    const gift = block("gift", [wrapper]);
    return { field, card, wrapper, gift };
  };

  it("reveals every block above the selection, not just the nearest", () => {
    const editor = bus();
    const { field, card, gift } = nested();

    revealAncestors(editor, field);

    // Both — revealing only the card would leave its row inside a collapsed gift.
    expect(isRevealed(editor, card)).toBe(true);
    expect(isRevealed(editor, gift)).toBe(true);
  });

  it("skips the non-blocks in between", () => {
    const editor = bus();
    const { field, wrapper } = nested();

    revealAncestors(editor, field);
    expect(isRevealed(editor, wrapper)).toBe(false);
  });

  /**
   * The rule that keeps a block readable as one row. `closestGroupBoundary`
   * answers inclusively because the unlock button needs it to; reusing it here
   * would expand a block the moment anybody clicked it.
   */
  it("does not reveal a block that is itself the selection", () => {
    const editor = bus();
    const { card, gift } = nested();

    revealAncestors(editor, card);
    expect(isRevealed(editor, card)).toBe(false);
    expect(isRevealed(editor, gift)).toBe(true);
  });

  it("never drills — a canvas click must not unlock a block", () => {
    const editor = bus();
    const { field, card, gift } = nested();

    revealAncestors(editor, field);
    expect(isDrilled(editor, card)).toBe(false);
    expect(isDrilled(editor, gift)).toBe(false);
  });
});

describe("drill", () => {
  it("implies reveal — you cannot re-order rows you cannot see", () => {
    const editor = bus();
    const a = block("a");

    setDrilled(editor, a, true);
    expect(isRevealed(editor, a)).toBe(true);
  });

  it("drilling out leaves the reveal alone", () => {
    const editor = bus();
    const a = block("a");

    setDrilled(editor, a, true);
    setDrilled(editor, a, false);
    expect(isDrilled(editor, a)).toBe(false);
    expect(isRevealed(editor, a)).toBe(true);
  });

  it("toggles and reports where it landed", () => {
    const editor = bus();
    const a = block("a");

    expect(toggleDrilled(editor, a)).toBe(true);
    expect(toggleDrilled(editor, a)).toBe(false);
  });
});

describe("drilledAncestor", () => {
  const tree = () => {
    const leaf = cmp("leaf");
    const inner = cmp("inner", {}, [leaf]);
    const cover = block("cover", [inner]);
    const page = cmp("page", {}, [cover]);
    return { leaf, inner, cover, page };
  };

  it("finds the drilled block a node sits inside", () => {
    const editor = bus();
    const { leaf, cover } = tree();

    expect(drilledAncestor(editor, leaf)).toBeNull();
    setDrilled(editor, cover, true);
    expect(drilledAncestor(editor, leaf)).toBe(cover);
  });

  it("is null for a block that is only revealed", () => {
    const editor = bus();
    const { leaf, cover } = tree();

    setRevealed(editor, cover, true);
    expect(drilledAncestor(editor, leaf)).toBeNull();
  });

  it("is null outside the block, which is what stops a node leaving it", () => {
    const editor = bus();
    const { cover, page } = tree();

    setDrilled(editor, cover, true);
    expect(drilledAncestor(editor, page)).toBeNull();
  });
});

describe("undrillOutside", () => {
  const two = () => {
    const leaf = cmp("leaf");
    const cover = block("cover", [leaf]);
    const other = block("other");
    const page = cmp("page", {}, [cover, other]);
    return { leaf, cover, other, page };
  };

  it("keeps a drill alive while the selection is inside it", () => {
    const editor = bus();
    const { leaf, cover } = two();

    setDrilled(editor, cover, true);
    undrillOutside(editor, leaf);
    expect(isDrilled(editor, cover)).toBe(true);
  });

  it("keeps it alive when the block itself is the selection", () => {
    const editor = bus();
    const { cover } = two();

    setDrilled(editor, cover, true);
    undrillOutside(editor, cover);
    expect(isDrilled(editor, cover)).toBe(true);
  });

  it("ends it when the selection moves to another block", () => {
    const editor = bus();
    const { cover, other } = two();

    setDrilled(editor, cover, true);
    undrillOutside(editor, other);
    expect(isDrilled(editor, cover)).toBe(false);
  });

  /** Leaving locks the block again; it does not collapse what you were reading. */
  it("leaves the reveal alone", () => {
    const editor = bus();
    const { cover, other } = two();

    setDrilled(editor, cover, true);
    undrillOutside(editor, other);
    expect(isRevealed(editor, cover)).toBe(true);
  });

  it("ends every drill when nothing is selected", () => {
    const editor = bus();
    const { cover, other } = two();

    setDrilled(editor, cover, true);
    setDrilled(editor, other, true);
    undrillOutside(editor, null);
    expect(isDrilled(editor, cover)).toBe(false);
    expect(isDrilled(editor, other)).toBe(false);
  });
});

describe("resetDrill", () => {
  it("drops both bits, because ids are only unique within a document", () => {
    const editor = bus();
    const a = block("a");

    setDrilled(editor, a, true);
    resetDrill(editor);
    expect(isDrilled(editor, a)).toBe(false);
    expect(isRevealed(editor, a)).toBe(false);
  });
});

/**
 * The one thing in this feature that reaches into grapesjs internals.
 *
 * `layer-manager/index.tsx` softens a `canMove` verdict when — and only when — the
 * refusal was `CanMoveReason.SourceReject`, i.e. the source's own `draggable` said
 * no while the target was willing. grapesjs declares that enum but does not export
 * it, so the panel carries the numeric value as a literal. This pins it: if a
 * grapesjs upgrade renumbers the enum, this fails instead of the panel silently
 * refusing every drilled move — or, far worse, silently permitting every move.
 */
describe("the CanMoveReason contract the drag gate depends on", () => {
  const REASON_SOURCE_REJECT = 1;

  const headless = (): Editor =>
    grapesjs.init({ headless: true, ...HEADLESS_RENDER_OPTIONS } as never);

  it("refuses a draggable:false source with SourceReject === 1", () => {
    const editor = headless();
    const [target] = editor.addComponents({
      tagName: "div",
      droppable: true,
      components: [{ tagName: "span", draggable: false }],
    } as never);
    const source = target!.components().at(0);

    const verdict = editor.Components.canMove(target!, source, 0);

    expect(verdict.result).toBe(false);
    expect(verdict.reason).toBe(REASON_SOURCE_REJECT);
  });

  it("distinguishes that from a target that refuses the source", () => {
    const editor = headless();
    const [target] = editor.addComponents({
      tagName: "div",
      droppable: false,
      components: [{ tagName: "span" }],
    } as never);
    const source = target!.components().at(0);

    const verdict = editor.Components.canMove(target!, source, 0);

    expect(verdict.result).toBe(false);
    expect(verdict.reason).not.toBe(REASON_SOURCE_REJECT);
  });
});
