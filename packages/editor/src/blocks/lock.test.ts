import { describe, expect, it } from "vitest";
import type { ComponentDefinition } from "./types";
import {
  assertNoHtmlStrings,
  assertNoHtmlStringsInPages,
  InvalidFragmentError,
} from "./validate";
import {
  closestGroupBoundary,
  groupChildren,
  isGroupBoundary,
  isSubtreeLocked,
  lockDefinitions,
  setSubtreeLocked,
  SRG_GROUP_PROP,
} from "./lock";

type Fake = {
  props: Record<string, unknown>;
  get: (key: string) => unknown;
  set: (next: Record<string, unknown>) => void;
  parent: () => Fake | undefined;
  components: () => Fake[];
};

/** A stand-in for a live GrapesJS component: `get`/`set`/`parent`/`components()`. */
const cmp = (props: Record<string, unknown>, children: Fake[] = []): Fake => {
  const node: Fake = {
    props,
    get: (key) => node.props[key],
    set: (next) => Object.assign(node.props, next),
    parent: () => node.props.__parent as Fake | undefined,
    components: () => children,
  };
  for (const child of children) child.props.__parent = node;
  return node;
};

/** Reads back the `name` of whatever `groupChildren` returned. */
const nameOf = (c: unknown) => (c as ReturnType<typeof cmp>).get("name");

describe("isGroupBoundary", () => {
  it("reads a plain definition by key and a component through get()", () => {
    expect(isGroupBoundary({ [SRG_GROUP_PROP]: true })).toBe(true);
    expect(isGroupBoundary(cmp({ [SRG_GROUP_PROP]: true }))).toBe(true);
  });

  it("is false for anything that has not opted in", () => {
    expect(isGroupBoundary({ tagName: "div" })).toBe(false);
    expect(isGroupBoundary(cmp({}))).toBe(false);
    // Truthiness is not enough — only `true` counts, so a stray string cannot
    // silently make an arbitrary component uneditable.
    expect(isGroupBoundary({ [SRG_GROUP_PROP]: "yes" })).toBe(false);
    expect(isGroupBoundary(null)).toBe(false);
    expect(isGroupBoundary(undefined)).toBe(false);
  });
});

describe("lockDefinitions", () => {
  const tree: ComponentDefinition[] = [
    {
      tagName: "div",
      name: "Container",
      components: [
        { tagName: "h3", type: "text", components: [{ type: "textnode", content: "Hi" }] },
        {
          tagName: "div",
          name: "Accounts",
          components: [
            { type: "srg-comp-gift-account-1", [SRG_GROUP_PROP]: true },
            { type: "srg-comp-gift-account-1", [SRG_GROUP_PROP]: true },
          ],
        },
      ],
    },
  ];

  const locked = lockDefinitions(tree);

  it("locks every structural node, at every depth", () => {
    const container = locked[0]!;
    expect(container).toMatchObject({
      draggable: false,
      removable: false,
      copyable: false,
    });

    const [heading, accounts] = container.components as ComponentDefinition[];
    expect(heading).toMatchObject({ draggable: false, removable: false });
    expect(accounts).toMatchObject({ draggable: false, removable: false });

    // The deepest node too — a textnode is still a component GrapesJS can move.
    const textnode = (heading!.components as ComponentDefinition[])[0]!;
    expect(textnode).toMatchObject({ draggable: false, removable: false });
  });

  it("stops at a nested group boundary, leaving it fully mobile", () => {
    const accounts = (locked[0]!.components as ComponentDefinition[])[1]!;
    for (const card of accounts.components as ComponentDefinition[]) {
      // This is the assertion that keeps "add a third rekening" working. If the
      // walk ever descends into a nested block, the gift block silently loses the
      // ability to gain or reorder account cards.
      expect(card.draggable).toBeUndefined();
      expect(card.removable).toBeUndefined();
      expect(card.copyable).toBeUndefined();
    }
  });

  it("lets a node keep an explicit value of its own", () => {
    const [out] = lockDefinitions([{ tagName: "div", draggable: true }]);
    expect(out!.draggable).toBe(true);
  });

  it("does not mutate its input", () => {
    expect(tree[0]!.draggable).toBeUndefined();
    expect(locked[0]).not.toBe(tree[0]);
  });

  it("leaves the tree valid — no HTML strings introduced", () => {
    expect(() => assertNoHtmlStrings(locked)).not.toThrow();
  });

  it("survives a components value that is not an array", () => {
    // `components` may legitimately be absent, and a malformed block must degrade
    // rather than throw on the way into the editor.
    const [out] = lockDefinitions([{ tagName: "div", components: undefined }]);
    expect(out).toMatchObject({ draggable: false });
    expect(out!.components).toBeUndefined();
  });
});

describe("groupChildren", () => {
  const card = (name: string) => cmp({ [SRG_GROUP_PROP]: true, name });

  const giftBlock = cmp({ [SRG_GROUP_PROP]: true, name: "Kado Digital" }, [
    cmp({ name: "Container" }, [
      cmp({ name: "Heading" }),
      cmp({ name: "Accounts" }, [card("Rekening A"), card("Rekening B")]),
      cmp({ name: "QRIS" }, [cmp({ name: "QRIS image" })]),
    ]),
  ]);

  it("returns the nearest group descendants, skipping the wrappers between", () => {
    const children = groupChildren<unknown>(giftBlock, ["fallback"]);
    expect(children).toHaveLength(2);
    expect(children.map(nameOf)).toEqual(["Rekening A", "Rekening B"]);
  });

  it("gives a block with no nested blocks a single leaf row", () => {
    const rsvp = cmp({ [SRG_GROUP_PROP]: true }, [
      cmp({ name: "Container" }, [cmp({ name: "Form" }), cmp({ name: "Status" })]),
    ]);
    expect(groupChildren<unknown>(rsvp, ["fallback"])).toEqual([]);
  });

  it("leaves an ordinary component's children exactly as GrapesJS computed them", () => {
    // The fallback carries GrapesJS's own `layerable` filtering and
    // `delegate.layer` redirection, so passing it through untouched matters.
    const fallback = ["a", "b"];
    expect(groupChildren<string>(cmp({ name: "div" }, [card("X")]), fallback)).toBe(
      fallback,
    );
  });

  it("does not descend past a nested group into its internals", () => {
    const nested = cmp({ [SRG_GROUP_PROP]: true, name: "Outer" }, [
      cmp({ [SRG_GROUP_PROP]: true, name: "Inner" }, [card("Deepest")]),
    ]);
    const children = groupChildren<unknown>(nested, []);
    expect(children).toHaveLength(1);
    expect(nameOf(children[0])).toBe("Inner");
  });
});

describe("the live-component side: closest / isSubtreeLocked / setSubtreeLocked", () => {
  /** A gift block: heading + two account cards, each with a locked child of its own. */
  const build = () => {
    const cardChild = () => cmp({ name: "Nomor", draggable: false });
    const cardA = cmp({ [SRG_GROUP_PROP]: true, name: "Rekening A" }, [cardChild()]);
    const cardB = cmp({ [SRG_GROUP_PROP]: true, name: "Rekening B" }, [cardChild()]);
    const heading = cmp({ name: "Heading", draggable: false, removable: false });
    const accounts = cmp({ name: "Accounts", draggable: false }, [cardA, cardB]);
    const container = cmp({ name: "Container", draggable: false }, [heading, accounts]);
    const block = cmp({ [SRG_GROUP_PROP]: true, name: "Kado Digital" }, [container]);
    const page = cmp({ name: "wrapper" }, [block]);
    return { page, block, container, heading, accounts, cardA, cardB };
  };

  it("resolves upward from any node inside a block to the block itself", () => {
    const { block, heading, cardA } = build();
    // The point of resolving upward: the user selects the heading they cannot
    // move, and the unlock button acts on the block holding it.
    expect(closestGroupBoundary(heading)).toBe(block);
    expect(closestGroupBoundary(block)).toBe(block);
    // A nested block resolves to *itself*, not to its parent block.
    expect(closestGroupBoundary(cardA)).toBe(cardA);
  });

  it("returns null outside any block, so the button never appears there", () => {
    expect(closestGroupBoundary(cmp({ name: "wrapper" }))).toBeNull();
  });

  it("reads the lock state off the internals, not off a second flag", () => {
    const { block } = build();
    expect(isSubtreeLocked(block)).toBe(true);
  });

  it("unlocks the internals and leaves nested blocks alone", () => {
    const { block, container, heading, cardA } = build();
    const nestedChildBefore = cardA.components()[0]!.props.draggable;

    setSubtreeLocked(block, false);

    expect(container.props).toMatchObject({ draggable: true, removable: true });
    expect(heading.props).toMatchObject({ draggable: true, removable: true });
    expect(isSubtreeLocked(block)).toBe(false);

    // The account card is a block of its own: its internals stay locked, and
    // unlocking the gift block must not reach through it.
    expect(cardA.props.draggable).toBeUndefined();
    expect(cardA.components()[0]!.props.draggable).toBe(nestedChildBefore);
  });

  it("round-trips back to locked", () => {
    const { block, heading } = build();
    setSubtreeLocked(block, false);
    setSubtreeLocked(block, true);
    expect(heading.props).toMatchObject({
      draggable: false,
      removable: false,
      copyable: false,
    });
    expect(isSubtreeLocked(block)).toBe(true);
  });

  it("treats a block with no structural children as locked", () => {
    // Otherwise the toggle would open in the wrong state for an empty block.
    const empty = cmp({ [SRG_GROUP_PROP]: true });
    expect(isSubtreeLocked(empty)).toBe(true);
  });
});

/**
 * ⚠️ The regression that matters most in this file.
 *
 * A `data-collection` holds exactly one template item, and losing it is unrecoverable —
 * the collection never self-heals and the next save emits `components: [undefined]`.
 * GrapesJS defends the item with `removable: false, draggable: false` defaults, but
 * `setSubtreeLocked(root, false)` used to hand `{ draggable: true, removable: true,
 * copyable: true }` to **every** descendant. The gallery's grid is deliberately unlocked,
 * so that walk went straight through it into the collection, and the block-lock button
 * sits on every selection inside a block.
 *
 * Without these assertions the fix is one tidy-up away from silently reverting, and the
 * symptom would be a customer's gallery going blank days later.
 */
describe("a collection item is never unlocked", () => {
  /** A gallery-shaped tree: locked heading, unlocked grid, a collection inside it. */
  const gallery = () => {
    const bound = cmp({ name: "photo", draggable: false, removable: false });
    const item = cmp(
      { name: "item", type: "data-collection-item", draggable: false, removable: false, copyable: false },
      [bound],
    );
    const collection = cmp({ name: "collection", type: "data-collection" }, [item]);
    const grid = cmp({ name: "grid", draggable: true, removable: true }, [collection]);
    const heading = cmp({ name: "heading", draggable: false, removable: false });
    const root = cmp({ name: "gallery", [SRG_GROUP_PROP]: true }, [heading, grid]);
    return { root, grid, collection, item, bound, heading };
  };

  it("keeps the item fixed when the block is unlocked", () => {
    const { root, item } = gallery();

    setSubtreeLocked(root, false);

    expect(item.get("removable")).toBe(false);
    expect(item.get("draggable")).toBe(false);
    expect(item.get("copyable")).toBe(false);
  });

  it("still unlocks everything else, including the item's own contents", () => {
    // The scope is the *container*, not the subtree: a designer must still be able to
    // restructure the row — add a caption, reorder the bound fields.
    const { root, grid, heading, bound } = gallery();

    setSubtreeLocked(root, false);

    expect(grid.get("removable")).toBe(true);
    expect(heading.get("removable")).toBe(true);
    expect(bound.get("removable")).toBe(true);
  });

  it("locks the item along with everything else when locking", () => {
    const { root, item, bound } = gallery();

    setSubtreeLocked(root, false);
    setSubtreeLocked(root, true);

    expect(item.get("removable")).toBe(false);
    expect(bound.get("removable")).toBe(false);
  });

  it("reads the lock state past a collection item rather than from it", () => {
    /**
     * An item is *always* `draggable: false`, so answering from one would make every
     * repeat-bearing block report "locked" for ever — and the button would offer to
     * unlock something already unlocked.
     */
    const item = cmp({ type: "data-collection-item", draggable: false });
    const sibling = cmp({ name: "sibling", draggable: true });
    const root = cmp({ [SRG_GROUP_PROP]: true }, [item, sibling]);

    expect(isSubtreeLocked(root)).toBe(false);

    sibling.set({ draggable: false });
    expect(isSubtreeLocked(root)).toBe(true);
  });
});

describe("assertNoHtmlStringsInPages", () => {
  const frames = (component: unknown) => [
    { id: "home", name: "Home", frames: [{ id: "frame", component }] },
  ];

  it("accepts a well-formed serialized project", () => {
    expect(() =>
      assertNoHtmlStringsInPages(
        frames({
          type: "wrapper",
          components: [
            { tagName: "h1", type: "text", components: [{ type: "textnode", content: "Hi" }] },
          ],
        }),
      ),
    ).not.toThrow();
  });

  it("rejects a string page component — the editor's own bootstrap shape", () => {
    // `{ name, component: "<section>…" }` is what the editor seeds a new canvas
    // with, so it reads as idiomatic. Rendering it headlessly throws
    // `DOMParser is not defined`.
    expect(() =>
      assertNoHtmlStringsInPages([{ name: "Home", component: "<section><h1>Hi</h1></section>" }]),
    ).toThrow(InvalidFragmentError);
  });

  it("rejects a string components inside a frame", () => {
    expect(() =>
      assertNoHtmlStringsInPages(frames({ type: "wrapper", components: "<div>Hi</div>" })),
    ).toThrow(InvalidFragmentError);
  });

  it("rejects a string buried deep in the tree", () => {
    expect(() =>
      assertNoHtmlStringsInPages(
        frames({
          type: "wrapper",
          components: [
            { tagName: "div", components: [{ tagName: "section", components: "<p>deep</p>" }] },
          ],
        }),
      ),
    ).toThrow(InvalidFragmentError);
  });

  it("names the offending node so it can be found", () => {
    try {
      assertNoHtmlStringsInPages(frames({ type: "wrapper", components: "<div/>" }));
      throw new Error("should have thrown");
    } catch (error) {
      expect((error as InvalidFragmentError).path).toBe(
        "data.pages[0].frames[0].component.components",
      );
    }
  });

  it("degrades rather than throwing on a malformed project", () => {
    // This runs on a write path. Its job is to catch the one failure it knows
    // how to name, not to become a second and stricter schema.
    expect(() => assertNoHtmlStringsInPages(undefined)).not.toThrow();
    expect(() => assertNoHtmlStringsInPages([])).not.toThrow();
    expect(() => assertNoHtmlStringsInPages([null, 42, "nope"])).not.toThrow();
    expect(() => assertNoHtmlStringsInPages([{ name: "Home", frames: "nope" }])).not.toThrow();
  });
});
