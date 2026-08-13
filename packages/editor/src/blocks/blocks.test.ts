import { describe, expect, it } from "vitest";
import grapesjs, { type Editor } from "grapesjs";
import { HEADLESS_RENDER_OPTIONS } from "../components/Editor/constants/default-options";
import { serializeBlock } from "./serialize";
import { insertBlockFragment } from "./deserialize";
import {
  assertNoHtmlStrings,
  assertValidFragment,
  fragmentProblem,
  InvalidFragmentError,
} from "./validate";
import { BLOCK_FRAGMENT_VERSION, emptyFragment } from "./types";

/**
 * A headless editor, the same way `renderProjectData` builds one — which is the
 * point: the serializer's whole job is to produce something that survives *this*
 * environment, where there is no DOM and no HTML parser.
 */
const headless = (projectData?: Record<string, unknown>): Editor =>
  grapesjs.init({
    headless: true,
    ...HEADLESS_RENDER_OPTIONS,
    ...(projectData ? { projectData } : {}),
  } as never);

/** A section as a designer would have built it: nested, and individually styled. */
const seedCover = (editor: Editor) => {
  const wrapper = editor.Pages.getSelected()!.getMainComponent();
  const [section] = wrapper.append({
    tagName: "section",
    attributes: { class: ["cover"] },
    components: [
      {
        tagName: "h1",
        type: "text",
        components: [{ type: "textnode", content: "Ayu & Budi" }],
      },
      {
        tagName: "img",
        type: "image",
        attributes: { src: "/api/media/file/hero.jpg" },
      },
    ],
  } as never) as never as [ReturnType<typeof wrapper.append> extends unknown ? any : never];

  const cover = section as any;
  const heading = cover.components().at(0);

  // Style the heading through the id rule, which is what the Style Manager does
  // when a designer tweaks one element rather than a class.
  editor.Css.setIdRule(heading.getId(), {
    color: "#5b4636",
    "font-family": '"Playfair Display", serif',
  });
  // ...and a class rule beside it, which must survive untouched.
  editor.Css.setRule(".cover", { padding: "48px" });

  return cover;
};

describe("assertNoHtmlStrings", () => {
  it("accepts component definition objects", () => {
    expect(() =>
      assertNoHtmlStrings([{ tagName: "div", components: [{ type: "textnode", content: "hi" }] }]),
    ).not.toThrow();
  });

  it("rejects an HTML string at the root", () => {
    expect(() => assertNoHtmlStrings("<div>nope</div>")).toThrow(InvalidFragmentError);
  });

  it("rejects an HTML string nested deep in the tree", () => {
    const tree = [
      { tagName: "section", components: [{ tagName: "div", components: "<p>hidden</p>" }] },
    ];
    expect(() => assertNoHtmlStrings(tree)).toThrow(/DOMParser/);
  });

  it("leaves textnode content alone — a string there is correct", () => {
    expect(() =>
      assertNoHtmlStrings([{ type: "textnode", content: "<not markup, just text>" }]),
    ).not.toThrow();
  });
});

describe("assertValidFragment", () => {
  it("accepts an empty fragment", () => {
    expect(() => assertValidFragment(emptyFragment())).not.toThrow();
  });

  it("refuses a fragment from a newer editor rather than guessing", () => {
    expect(() =>
      assertValidFragment({ ...emptyFragment(), version: BLOCK_FRAGMENT_VERSION + 1 }),
    ).toThrow(/newer version/);
  });

  it("reports the path to the offending node", () => {
    const problem = fragmentProblem({
      version: BLOCK_FRAGMENT_VERSION,
      components: [{ tagName: "div", components: "<p>x</p>" }],
    });
    expect(problem).toMatch(/components\[0\]\.components/);
  });
});

describe("serializeBlock", () => {
  it("rewrites id-keyed rules as namespaced class rules and drops the ids", () => {
    const editor = headless();
    const cover = seedCover(editor);

    const fragment = serializeBlock(editor, cover, { namespace: "cover-1" });

    const idRule = fragment.styles.find((rule) =>
      String(rule.selectorsAdd).startsWith(".cover-1-"),
    );
    expect(idRule, "the heading's id rule should have become a class rule").toBeDefined();
    expect(idRule!.style).toMatchObject({ color: "#5b4636" });

    // No `#id` survives anywhere in the stylesheet...
    for (const rule of fragment.styles) {
      expect(String(rule.selectorsAdd)).not.toContain("#");
    }

    // ...and no component carries an explicit id.
    const ids: unknown[] = [];
    const walk = (node: any) => {
      if (node?.attributes?.id !== undefined) ids.push(node.attributes.id);
      (Array.isArray(node?.components) ? node.components : []).forEach(walk);
    };
    fragment.components.forEach(walk);
    expect(ids).toEqual([]);

    // The generated class is on the element the rule now targets.
    const generated = String(idRule!.selectorsAdd).replace(".", "");
    const heading = (fragment.components[0] as any).components[0];
    expect(heading.classes).toContain(generated);
  });

  it("keeps class rules as authored", () => {
    const editor = headless();
    const cover = seedCover(editor);

    const fragment = serializeBlock(editor, cover, { namespace: "cover-1" });

    const classRule = fragment.styles.find((rule) => rule.selectorsAdd === ".cover");
    expect(classRule?.style).toMatchObject({ padding: "48px" });
    expect((fragment.components[0] as any).classes).toContain("cover");
  });

  it("leaves rules that also target the host page behind", () => {
    const editor = headless();
    const cover = seedCover(editor);
    editor.Css.setRule(".page-shell .cover", { margin: "0 auto" });

    const fragment = serializeBlock(editor, cover, { namespace: "cover-1" });

    expect(
      fragment.styles.some((rule) => String(rule.selectorsAdd).includes("page-shell")),
    ).toBe(false);
  });

  it("collects image sources as assets", () => {
    const editor = headless();
    const cover = seedCover(editor);

    const fragment = serializeBlock(editor, cover, { namespace: "cover-1" });

    expect(fragment.assets).toEqual([{ src: "/api/media/file/hero.jpg" }]);
  });

  it("produces a fragment that validates", () => {
    const editor = headless();
    const cover = seedCover(editor);

    expect(fragmentProblem(serializeBlock(editor, cover))).toBeNull();
  });
});

describe("insertBlockFragment", () => {
  it("round-trips into a fresh project and renders headless", () => {
    const source = headless();
    const fragment = serializeBlock(source, seedCover(source), { namespace: "cover-1" });

    const target = headless();
    insertBlockFragment(target, fragment);

    // The load-bearing assertion: this is the call that 500s the published page
    // when a block carries an HTML string, because there is no DOMParser here.
    const html = target.getHtml({ asDocument: false, tag: "div", keepInlineStyle: true });
    const css = target.getCss({ keepUnusedStyles: true }) ?? "";

    expect(html).toContain("Ayu &amp; Budi");
    expect(css).toContain("#5b4636");
    expect(css).toContain("padding:48px");
  });

  it("is idempotent on styles — two instances share one stylesheet", () => {
    const source = headless();
    const fragment = serializeBlock(source, seedCover(source), { namespace: "cover-1" });

    const target = headless();
    insertBlockFragment(target, fragment);
    const afterFirst = target.Css.getRules().length;
    insertBlockFragment(target, fragment);

    expect(target.Css.getRules().length).toBe(afterFirst);

    // Two instances, and the styling still applies to both — which is only true
    // because the styles hang off classes rather than the ids GrapesJS just
    // regenerated for the second copy.
    const html = target.getHtml({ asDocument: false, tag: "div", keepInlineStyle: true });
    expect(html.match(/cover-1-/g)?.length ?? 0).toBeGreaterThanOrEqual(2);
  });

  it("refuses a fragment carrying an HTML string", () => {
    const target = headless();
    expect(() =>
      insertBlockFragment(target, {
        version: BLOCK_FRAGMENT_VERSION,
        components: [{ tagName: "div", components: "<p>boom</p>" }],
        styles: [],
        fontFamilies: [],
        assets: [],
      }),
    ).toThrow(InvalidFragmentError);
  });
});

describe("repeatable lists cannot be sold as blocks", () => {
  /** A section containing a repeat over a content field, rendering three rows. */
  const seedWithRepeat = (editor: Editor) => {
    const wrapper = editor.Pages.getSelected()!.getMainComponent();
    const [section] = wrapper.append({
      tagName: "section",
      attributes: { class: ["gallery-section"] },
      components: [
        {
          type: "data-collection",
          dataResolver: {
            collectionId: "gallery",
            dataSource: {
              type: "data-variable",
              path: "content.values.gallery",
            },
          },
          components: [
            {
              type: "data-collection-item",
              attributes: { class: ["srg-repeat-item"] },
              components: [
                {
                  type: "text",
                  editable: false,
                  content: {
                    type: "data-variable",
                    collectionId: "gallery",
                    variableType: "currentItem",
                    path: "caption",
                    defaultValue: "",
                  },
                },
              ],
            },
          ],
        },
      ],
    } as never) as never as any[];

    return section as any;
  };

  /** `pages` is required alongside `projectData` — Canvas.init reads its frames. */
  const withRows = () =>
    headless({
      pages: [{ frames: [{ component: { type: "wrapper" } }] }],
      dataSources: [
        {
          id: "content",
          schema: {},
          records: [
            {
              id: "values",
              gallery: [{ caption: "A" }, { caption: "B" }, { caption: "C" }],
            },
          ],
        },
      ],
    });

  it("refuses with a message that says what to do", () => {
    const editor = withRows();
    const section = seedWithRepeat(editor);

    expect(() => serializeBlock(editor, section)).toThrow(InvalidFragmentError);
    expect(() => serializeBlock(editor, section)).toThrow(
      /repeatable list.*cannot be saved as a block/i,
    );
  });

  it("refuses before the node-count guard, whose message would mislead", () => {
    // A rendered collection walks N live nodes against one in JSON — measured 7
    // against 3 for three rows — so without the earlier refusal a designer would
    // be told the serializer is "refusing to guess which style belongs to which
    // element", which is true and useless.
    const editor = withRows();
    const section = seedWithRepeat(editor);

    expect(() => serializeBlock(editor, section)).not.toThrow(/Refusing to guess/);
  });

  it("still serializes a section that has no repeat in it", () => {
    const editor = withRows();
    const cover = seedCover(editor);

    expect(() => serializeBlock(editor, cover, { namespace: "cover" })).not.toThrow();
  });
});

describe("data bindings survive validation", () => {
  it("accepts a fragment carrying a repeat's resolver", () => {
    // `assertNoHtmlStrings` checks `components` only; `dataResolver` and a
    // resolver-valued `content` are objects, not parsed markup.
    expect(() =>
      assertValidFragment({
        version: BLOCK_FRAGMENT_VERSION,
        components: [
          {
            type: "data-collection",
            dataResolver: { collectionId: "gallery" },
            components: [
              {
                type: "data-collection-item",
                components: [
                  {
                    type: "text",
                    content: { type: "data-variable", path: "content.values.x" },
                  },
                ],
              },
            ],
          },
        ],
      }),
    ).not.toThrow();
  });
});
