import { describe, expect, it } from "vitest";
import { renderProjectData } from "./render-project-data";
import { boundStyleAttr } from "./bound-styles";

/**
 * A bound style, through the real render path.
 *
 * `bound-styles.test.ts` pins the merge as arithmetic. This pins the thing the
 * arithmetic is for: that `getHtml`'s `attributes` callback reaches every component
 * of every type, once per **rendered row**, with the row's already-resolved value —
 * and therefore that the published-page half of a bound style needs **no plugin**
 * ([ADR 0038]). Every render below passes `plugins: []` for that reason.
 */

const PALETTE = [
  { colour: "#8a9a5b", name: "Sage" },
  { colour: "#c9a227", name: "Emas" },
  { colour: "#2f4858", name: "Navy" },
];

const rowVar = (path: string) => ({
  type: "data-variable",
  collectionId: "dresscode",
  variableType: "currentItem" as const,
  path,
  defaultValue: "",
});

const SCHEMA = {
  type: "json",
  control: "repeater",
  label: "Dresscode",
  fields: [
    { name: "colour", type: "string", control: "color", label: "Warna" },
    { name: "name", type: "string", control: "text", label: "Nama" },
  ],
};

/** One repeat over the palette, with `children` as the row template. */
const publish = (children: Record<string, unknown>[]) =>
  renderProjectData(
    {
      dataSources: [
        { id: "content", records: [{ id: "values" }], schema: { dresscode: SCHEMA } },
      ],
      pages: [
        {
          frames: [
            {
              component: {
                type: "wrapper",
                components: [
                  {
                    type: "data-collection",
                    dataResolver: {
                      collectionId: "dresscode",
                      dataSource: {
                        type: "data-variable",
                        path: "content.values.dresscode",
                      },
                    },
                    components: [
                      { type: "data-collection-item", components: children },
                    ],
                  },
                ],
              },
            },
          ],
        },
      ],
    } as never,
    { plugins: [], env: "production", contentValues: { dresscode: PALETTE } },
  );

describe("a bound style on the published page", () => {
  it("paints every row its own value, with no plugin loaded", () => {
    const { html } = publish([
      {
        tagName: "div",
        classes: ["srg-swatch"],
        attributes: { [boundStyleAttr("background-color")]: rowVar("colour") },
      },
    ]);

    for (const row of PALETTE) {
      expect(html).toContain(`background-color:${row.colour}`);
    }
    // And the marker never reaches a guest.
    expect(html).not.toContain("data-srg-style");
  });

  /**
   * The two types that override `getAttrToHTML`, and the one that does not.
   * `ComponentImage`/`ComponentVideo` call `_super` without `opts`, dropping
   * `keepInlineStyle` and deleting their own `style` — the callback runs *after*
   * that, so a bound style survives on them anyway. See RISKS.
   */
  it("reaches a text and an image, not only a plain div", () => {
    const { html } = publish([
      {
        type: "text",
        tagName: "p",
        editable: false,
        classes: ["srg-label"],
        attributes: { [boundStyleAttr("color")]: rowVar("colour") },
        content: rowVar("name"),
      },
      {
        type: "image",
        classes: ["srg-pic"],
        src: "/x.png",
        attributes: { [boundStyleAttr("border-color")]: rowVar("colour") },
      },
    ]);

    for (const row of PALETTE) {
      expect(html).toContain(`color:${row.colour}`);
      expect(html).toContain(`border-color:${row.colour}`);
    }
  });

  /**
   * ⚠️ The wrapper case. The callback fires for the page wrapper and the collection
   * node too, both with an empty attribute bag — an earlier draft that wrote `style`
   * unconditionally painted the whole page.
   */
  it("leaves the wrapper and the collection alone", () => {
    const { html } = publish([
      {
        tagName: "div",
        attributes: { [boundStyleAttr("background-color")]: rowVar("colour") },
      },
    ]);

    // Three swatches, and nothing else carrying a background.
    expect(html.match(/background-color:/g)).toHaveLength(3);
  });

  it("emits no declaration for a row whose value is blank", () => {
    const { html } = renderProjectData(
      {
        dataSources: [
          {
            id: "content",
            records: [{ id: "values" }],
            schema: { dresscode: SCHEMA },
          },
        ],
        pages: [
          {
            frames: [
              {
                component: {
                  type: "wrapper",
                  components: [
                    {
                      type: "data-collection",
                      dataResolver: {
                        collectionId: "dresscode",
                        dataSource: {
                          type: "data-variable",
                          path: "content.values.dresscode",
                        },
                      },
                      components: [
                        {
                          type: "data-collection-item",
                          components: [
                            {
                              tagName: "div",
                              classes: ["srg-swatch"],
                              attributes: {
                                [boundStyleAttr("background-color")]:
                                  rowVar("colour"),
                              },
                            },
                          ],
                        },
                      ],
                    },
                  ],
                },
              },
            ],
          },
        ],
      } as never,
      {
        plugins: [],
        env: "production",
        contentValues: { dresscode: [{ colour: "", name: "Belum" }] },
      },
    );

    expect(html).not.toContain("background-color");
    expect(html).not.toContain("data-srg-style");
  });

  /**
   * A **root** binding is unaffected: it still goes through the Style Manager's own
   * channel and lands in an `#id` rule, which is per breakpoint and per state. Only
   * a repeat column needs the per-element one.
   */
  it("leaves a plain unbound style in the stylesheet where it was", () => {
    const { html, css } = renderProjectData(
      {
        dataSources: [{ id: "content", records: [{ id: "values" }] }],
        styles: [
          { selectors: [{ name: "boxed", type: 2 }], style: { color: "#123456" } },
        ],
        pages: [
          {
            frames: [
              {
                component: {
                  type: "wrapper",
                  components: [{ tagName: "div", attributes: { id: "boxed" } }],
                },
              },
            ],
          },
        ],
      } as never,
      { plugins: [], env: "production" },
    );

    expect(css).toContain("#123456");
    expect(html).not.toContain("style=");
  });
});
