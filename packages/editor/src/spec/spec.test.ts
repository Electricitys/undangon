import { describe, expect, it } from "vitest";
import { CONTENT_FIELD_CONTROLS } from "../content-fields";
import { GUEST_FIELDS } from "../guest-fields";
import { assertNoHtmlStringsInPages } from "../blocks/validate";
import {
  EDITOR_SPEC,
  EDITOR_SPEC_VERSION,
  findUnrenderableTypes,
  isRenderableComponentType,
  RENDERABLE_COMPONENT_TYPES,
} from "./index";

describe("isRenderableComponentType", () => {
  it("accepts every type that runs in production", () => {
    for (const type of RENDERABLE_COMPONENT_TYPES) {
      expect(isRenderableComponentType(type)).toBe(true);
    }
  });

  it("accepts an absent type — a plain element is the common case", () => {
    // `{ tagName: "div" }` gets GrapesJS's `default` type. Treating "no type" as
    // a violation would reject almost every node in a well-formed tree.
    expect(isRenderableComponentType(undefined)).toBe(true);
    expect(isRenderableComponentType(null)).toBe(true);
    expect(isRenderableComponentType("default")).toBe(true);
  });

  it("rejects a type no plugin registers for production", () => {
    // An editor-only type does not error on the published page — it degrades to
    // a bare div, losing its styling, traits and script with nothing to show for
    // it. That silence is why this list exists.
    expect(isRenderableComponentType("srg-comp-invented-1")).toBe(false);
    expect(isRenderableComponentType("carousel")).toBe(false);
    expect(isRenderableComponentType(42)).toBe(false);
  });
});

describe("findUnrenderableTypes", () => {
  const framed = (component: unknown) => [
    { id: "home", name: "Home", frames: [{ id: "frame", component }] },
  ];

  it("passes a tree built from the closed vocabulary", () => {
    const pages = framed({
      type: "wrapper",
      components: [
        {
          tagName: "section",
          components: [
            { tagName: "h1", type: "text", components: [{ type: "textnode", content: "Hi" }] },
          ],
        },
        { type: "srg-comp-gift-1" },
      ],
    });
    expect(findUnrenderableTypes(pages)).toEqual([]);
  });

  it("finds an invented type, and says where", () => {
    const pages = framed({
      type: "wrapper",
      components: [{ tagName: "div", components: [{ type: "srg-comp-carousel-1" }] }],
    });

    const found = findUnrenderableTypes(pages);
    expect(found).toHaveLength(1);
    expect(found[0]!.type).toBe("srg-comp-carousel-1");
    expect(found[0]!.path).toContain("components");
  });

  it("reports every offender in one pass", () => {
    // A generator repairs a whole document per round-trip; returning the first
    // failure would cost one model call per bad node.
    const pages = framed({
      type: "wrapper",
      components: [{ type: "bogus-a" }, { type: "bogus-b" }],
    });
    expect(findUnrenderableTypes(pages).map((f) => f.type)).toEqual([
      "bogus-a",
      "bogus-b",
    ]);
  });

  it("degrades on a malformed project rather than throwing", () => {
    expect(findUnrenderableTypes(undefined)).toEqual([]);
    expect(findUnrenderableTypes([null, 7])).toEqual([]);
    expect(findUnrenderableTypes([{ name: "Home", frames: "nope" }])).toEqual([]);
  });
});

describe("EDITOR_SPEC stays true to the registries", () => {
  // These are the drift guards. The spec's prose is hand-written, but every
  // enumeration is interpolated — so adding a control or a guest field and
  // forgetting the prompt fails here rather than silently teaching a model a
  // vocabulary the editor does not have.

  it("documents every content-field control with its storage type", () => {
    for (const control of CONTENT_FIELD_CONTROLS) {
      expect(EDITOR_SPEC).toContain(`\`${control.value}\` | \`${control.type}\``);
    }
  });

  it("documents every guest field", () => {
    for (const field of GUEST_FIELDS) {
      expect(EDITOR_SPEC).toContain(`guest.values.${field.name}`);
    }
  });

  it("documents every renderable component type", () => {
    for (const type of RENDERABLE_COMPONENT_TYPES) {
      expect(EDITOR_SPEC).toContain(`\`${type}\``);
    }
  });

  it("states the three rules that break a published page", () => {
    expect(EDITOR_SPEC).toContain("never an HTML string");
    expect(EDITOR_SPEC).toContain("editable");
    expect(EDITOR_SPEC).toContain("/^[A-Za-z_][A-Za-z0-9_]*$/");
  });

  it("carries a version so a stale generation is identifiable", () => {
    expect(EDITOR_SPEC).toContain(`v${EDITOR_SPEC_VERSION}`);
  });

  it("is long enough to be worth caching", () => {
    // Prompt caching needs a 512-token prefix on Opus 5; ~4 chars per token puts
    // the floor around 2 KB. Well clear of it, but assert so a future trim does
    // not silently make every generation pay full price.
    expect(EDITOR_SPEC.length).toBeGreaterThan(4000);
  });
});

describe("the spec's worked example obeys the spec", () => {
  // The example does more teaching than any of the prose, so it is the worst
  // possible place for a mistake — a model will copy its shape exactly.
  const example = (() => {
    const blocks = [...EDITOR_SPEC.matchAll(/```json\n([\s\S]*?)```/g)].map(
      (m) => m[1]!,
    );
    // The complete document is the largest block; the others are fragments.
    const largest = blocks.sort((a, b) => b.length - a.length)[0]!;
    return JSON.parse(largest) as Record<string, unknown>;
  })();

  it("parses, and has exactly the seven permitted keys", () => {
    expect(Object.keys(example).sort()).toEqual([
      "dataSources",
      "fontFamilies",
      "pages",
      "state",
      "styles",
      "symbols",
      "title",
    ]);
  });

  it("has no HTML strings", () => {
    expect(() => assertNoHtmlStringsInPages(example.pages)).not.toThrow();
  });

  it("uses only renderable component types", () => {
    expect(findUnrenderableTypes(example.pages)).toEqual([]);
  });

  it("declares fonts with an `id`, not just a family", () => {
    // The example originally said `{ family: "Cormorant Garamond" }`, which the
    // font plugin rejects outright ("Invalid font data received") — no
    // `@font-face` is emitted and the page silently falls back to a system font.
    // Nothing errored; it was only visible in a dev-server log line.
    const fonts = example.fontFamilies as { id?: string; family?: string }[];
    expect(fonts.length).toBeGreaterThan(0);
    for (const font of fonts) {
      expect(font.id, "a font without `id` is dropped").toBeTruthy();
      expect(font.family).toBeTruthy();
    }
  });

  it("declares content fields whose control/type pairs are legal", () => {
    const source = (example.dataSources as { id: string; schema: Record<string, { control: string; type: string }> }[])
      .find((s) => s.id === "content")!;

    for (const [name, field] of Object.entries(source.schema)) {
      const control = CONTENT_FIELD_CONTROLS.find((c) => c.value === field.control);
      expect(control, `unknown control on ${name}`).toBeDefined();
      expect(field.type, `wrong storage type on ${name}`).toBe(control!.type);
    }
  });
});
