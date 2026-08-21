import { describe, expect, it } from "vitest";
import grapesjs, { type Editor, type Property } from "grapesjs";

import { HEADLESS_RENDER_OPTIONS } from "../../../constants/default-options";
import { DEFAULT_UNDANGON_STYLE_MANAGER_CONFIG } from "../../../constants/default-undangon-style-manager-config";
import { DEFAULT_DEVICE_ID, EDITOR_DEVICES } from "../../../constants/devices";
import {
  candidateKeys,
  matchPropertyBreakpoints,
  readBreakpoints,
} from "./breakpoint-styles";

const headless = (sectors: unknown[] = []): Editor =>
  grapesjs.init({
    headless: true,
    ...HEADLESS_RENDER_OPTIONS,
    deviceManager: { default: DEFAULT_DEVICE_ID, devices: EDITOR_DEVICES },
    styleManager: { custom: true, sectors },
  } as never);

/** A selected component, ready to be styled on whichever device is current. */
const selectBox = (editor: Editor) => {
  const [box] = editor.Pages.getSelected()!
    .getMainComponent()
    .append({ tagName: "div" } as never);
  editor.select(box!);
  return box!;
};

/**
 * The four methods `matchPropertyBreakpoints` asks a `Property` for.
 *
 * A stub rather than the real model because a headless `PropertyNumber` cannot
 * parse a value — `parseValue` reaches through `this.input`, which only exists
 * once a view is mounted, so styling a component with the real sectors
 * registered throws out of band. The property shapes those sectors actually
 * produce are pinned separately, against the real thing, at the bottom of this
 * file.
 */
const fakeProp = (
  name: string,
  {
    parent,
    children,
    setHere = false,
  }: { parent?: string; children?: string[]; setHere?: boolean } = {},
): Property =>
  ({
    getName: () => name,
    hasValue: () => setHere,
    getParent: () => (parent ? { getName: () => parent } : null),
    getProperties: children
      ? () => children.map((child) => ({ getName: () => child }))
      : undefined,
  }) as unknown as Property;

describe("readBreakpoints", () => {
  it("reads one rule per breakpoint and marks the current one", () => {
    const editor = headless();
    const box = selectBox(editor);

    box.addStyle({ "font-size": "12px" });
    editor.setDevice("laptop");
    box.addStyle({ "font-size": "20px" });

    expect(
      readBreakpoints(editor).breakpoints.map((b) => [
        b.media.id,
        b.style["font-size"] ?? null,
        b.isCurrent,
      ]),
    ).toEqual([
      ["mobile", "12px", false],
      ["tablet", null, false],
      ["laptop", "20px", true],
    ]);
  });

  it("keeps states apart", () => {
    // A rule is per state. Reading the base rule while `hover` is selected would
    // tell a designer the hover colour is set on a breakpoint that has no hover
    // rule at all.
    const editor = headless();
    const box = selectBox(editor);
    box.addStyle({ color: "red" });

    editor.Selectors.setState("hover");

    expect(readBreakpoints(editor).breakpoints[0]!.style).toEqual({});
  });

  it("answers empty with nothing selected", () => {
    expect(readBreakpoints(headless())).toEqual({ breakpoints: [] });
  });
});

describe("matchPropertyBreakpoints", () => {
  const styled = (
    edits: Array<[device: string, style: Record<string, string>]>,
    current: string,
  ) => {
    const editor = headless();
    const box = selectBox(editor);
    for (const [device, style] of edits) {
      editor.setDevice(device);
      box.addStyle(style);
    }
    editor.setDevice(current);
    return readBreakpoints(editor);
  };

  it("finds a value left on a narrower breakpoint", () => {
    const snapshot = styled([["mobile", { "font-size": "12px" }]], "laptop");
    const result = matchPropertyBreakpoints(fakeProp("font-size"), snapshot);

    expect(result.hasOthers).toBe(true);
    expect(result.others.map((o) => o.breakpoint.media.id)).toEqual(["mobile"]);
    // Narrower is the cascade working as designed, not a warning.
    expect(result.maskedBy).toBeNull();
  });

  it("flags a wider breakpoint as masking the edit you are making", () => {
    const snapshot = styled(
      [
        ["mobile", { "font-size": "12px" }],
        ["laptop", { "font-size": "20px" }],
      ],
      "mobile",
    );
    const result = matchPropertyBreakpoints(
      fakeProp("font-size", { setHere: true }),
      snapshot,
    );

    expect(result.maskedBy?.breakpoint.media.id).toBe("laptop");
    expect(result.maskedBy?.value).toBe("20px");
  });

  it("names the nearest wider breakpoint, not the widest", () => {
    // The one that takes over first is the one a designer needs to open.
    const snapshot = styled(
      [
        ["tablet", { color: "red" }],
        ["laptop", { color: "blue" }],
      ],
      "mobile",
    );

    expect(
      matchPropertyBreakpoints(fakeProp("color"), snapshot).maskedBy?.breakpoint
        .media.id,
    ).toBe("tablet");
  });

  it("counts Responsive and Mobile as one breakpoint", () => {
    // Both write the base rule. Viewed from Responsive, a value written on
    // Mobile is not "somewhere else" — it is the value in the field.
    const snapshot = styled(
      [["mobile", { "font-size": "12px" }]],
      "responsive",
    );

    expect(
      matchPropertyBreakpoints(fakeProp("font-size"), snapshot),
    ).toMatchObject({ hasOthers: false, maskedBy: null });
  });

  it("finds a composite child under the shorthand its parent wrote", () => {
    // `padding` is a combined composite: the panel writes one declaration, so a
    // `padding-top` field looking only for `padding-top` would report nothing
    // while the value is plainly on screen.
    const snapshot = styled([["mobile", { padding: "4px 8px" }]], "laptop");
    const [match] = matchPropertyBreakpoints(
      fakeProp("padding-top", { parent: "padding" }),
      snapshot,
    ).others;

    expect(match).toMatchObject({
      matchedKey: "padding",
      value: "4px 8px",
      isShorthand: true,
    });
  });

  it("finds a detached stack's value under its child declarations", () => {
    // `background` writes its layers out individually (`detached: true`), so the
    // parent's own name never appears in the rule.
    const snapshot = styled(
      [["mobile", { "background-image": "url(a.png)" }]],
      "laptop",
    );
    const [match] = matchPropertyBreakpoints(
      fakeProp("background", {
        children: ["background-image", "background-repeat"],
      }),
      snapshot,
    ).others;

    expect(match).toMatchObject({
      matchedKey: "background-image",
      isShorthand: true,
    });
  });

  it("prefers an exact match over a shorthand", () => {
    // The exact key is the one the property can clear by itself, so the row's
    // clear button stays enabled.
    const snapshot = styled(
      [["mobile", { padding: "4px", "padding-top": "9px" }]],
      "laptop",
    );

    expect(
      matchPropertyBreakpoints(
        fakeProp("padding-top", { parent: "padding" }),
        snapshot,
      ).others[0],
    ).toMatchObject({ matchedKey: "padding-top", isShorthand: false });
  });

  it("says nothing when the property is set only where you are", () => {
    const snapshot = styled([["laptop", { "font-size": "20px" }]], "laptop");

    expect(
      matchPropertyBreakpoints(
        fakeProp("font-size", { setHere: true }),
        snapshot,
      ),
    ).toMatchObject({ hasOthers: false, isSetHere: true, maskedBy: null });
  });
});

describe("candidateKeys, against the shipped sectors", () => {
  /**
   * Pins the assumption the stub above encodes: that composites hand back real
   * CSS sub-property names, and that `background` is the detached stack whose
   * children have to be searched. If GrapesJS changes either, the matching goes
   * quietly wrong rather than loudly.
   */
  const propsByName = () => {
    const editor = headless([
      ...(DEFAULT_UNDANGON_STYLE_MANAGER_CONFIG.sectors as unknown[]),
    ]);
    // `getSectors` hands back a Backbone collection, not an array.
    const entries = [...editor.Styles.getSectors()].flatMap((sector) =>
      sector.getProperties().map((prop) => [prop.getName(), prop] as const),
    );
    return new Map(entries);
  };

  it("expands padding into its four sides", () => {
    expect(candidateKeys(propsByName().get("padding")!)).toEqual([
      "padding",
      "padding-top",
      "padding-right",
      "padding-bottom",
      "padding-left",
    ]);
  });

  it("expands background into the layers it writes separately", () => {
    const background = propsByName().get("background")!;

    expect(background.get("detached")).toBe(true);
    expect(candidateKeys(background)).toContain("background-image");
  });

  it("leaves a plain property as its own single key", () => {
    expect(candidateKeys(propsByName().get("font-size")!)).toEqual([
      "font-size",
    ]);
  });
});
