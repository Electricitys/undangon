import { describe, expect, it } from "vitest";
import grapesjs, { type Editor } from "grapesjs";
import { HEADLESS_RENDER_OPTIONS } from "../components/Editor/constants/default-options";
import { renderProjectData } from "./render-project-data";

/**
 * A `data-variable` resolver on a **custom attribute**.
 *
 * ## Why this file exists
 *
 * The bind picker writes three traits — `content` on a text node, `src` on an image
 * and `href` on a link (`BindableTrait` in `ContentBinding/use-content-binding.ts`).
 * Anything else a block wants bound to a content field has to reach for an
 * attribute, and blocks do want that: a countdown needs a target datetime, and
 * *Add to calendar* needs one per repeat row. None of those is text, an image or a
 * link.
 *
 * ⚠️ `href` binds *through* this very channel — it is an attribute resolver, not a
 * prop ([ADR 0032]) — so the rule below applies to it too, and `plugins/Link`'s
 * conversion is careful never to put `class` into `attributes` for that reason.
 *
 * That channel works. It is also **silently destroyed by one adjacent property**,
 * and the failure is invisible in every way that matters — the HTML renders
 * correctly, the canvas looks right, and nothing throws. Only the *saved document*
 * is wrong, and it is wrong permanently: the resolver is replaced by whatever the
 * value happened to be at save time, so the customer's field stops driving the
 * block and re-binding by hand is the only repair.
 *
 * So this file is a fence, not a feature test. The fourth case asserts the broken
 * behaviour on purpose: it pins a GrapesJS implementation detail, so a library bump
 * that changes it fails **here** rather than by quietly un-binding shipped blocks.
 *
 * ## The rule it enforces
 *
 * **A node carrying an attribute resolver puts its classes in the `classes` key,
 * never in `attributes.class`.**
 *
 * `Component.initClasses` ends by lifting `class` out of `attributes` with a plain
 * `set('attributes', restAttr)`, and `restAttr` is read from `this.get('attributes')`
 * — which by then holds **already-evaluated** values. So the resolver watcher drops
 * its listener and then sees a plain string. Every block written before this was
 * discovered uses `attributes: { class: [...] }`, which is fine for those blocks
 * because none of them binds an attribute.
 *
 * Headless throughout, which is also the environment `renderProjectData` builds — so
 * these assertions double as proof the shape survives a published render.
 */

const EVENT_DATE = "2026-11-14T09:00";

const dataSources = () => [
  { id: "content", records: [{ id: "values", eventDate: EVENT_DATE }] },
];

/** The resolver a block ships in its type defaults. */
const resolver = {
  type: "data-variable",
  path: "content.values.eventDate",
  defaultValue: "",
};

const project = (node: Record<string, unknown>) => ({
  dataSources: dataSources(),
  pages: [{ frames: [{ component: { type: "wrapper", components: [node] } }] }],
});

const headless = (node: Record<string, unknown>): Editor =>
  grapesjs.init({
    headless: true,
    ...HEADLESS_RENDER_OPTIONS,
    dataSources: dataSources(),
    projectData: project(node),
  } as never);

/** What the *saved* document holds — the only place the damage is visible. */
const saved = (editor: Editor) => JSON.stringify(editor.getProjectData());

describe("a data-variable resolver on a custom attribute", () => {
  it("resolves into the published HTML", () => {
    const editor = headless({
      tagName: "div",
      attributes: { "data-target-at": resolver },
    });

    expect(editor.getHtml()).toContain(`data-target-at="${EVENT_DATE}"`);
  });

  it("round-trips as a resolver, not as the resolved value", () => {
    // The whole point: the block stays bound to the field, so the *customer* owns
    // the date. A saved literal would silently make it the designer's.
    const editor = headless({
      tagName: "div",
      attributes: { "data-target-at": resolver },
    });

    expect(saved(editor)).toContain("data-variable");
    expect(saved(editor)).not.toContain(`"data-target-at":"${EVENT_DATE}"`);
  });

  it("re-resolves when the record changes", () => {
    const editor = headless({
      tagName: "div",
      attributes: { "data-target-at": resolver },
    });

    const record = editor.DataSources.get("content")!.getRecord("values")!;
    record.set("eventDate", "2027-01-02T18:30");

    const target = editor.Pages.getSelected()!
      .getMainComponent()
      .components()
      .at(0)!;

    expect(target.getAttributes()["data-target-at"]).toBe("2027-01-02T18:30");
  });

  it("resolves to defaultValue, never the literal path, for an undeclared field", () => {
    // A designer who never declared `eventDate`, or a customer who cleared it. The
    // block must render empty and take its no-date branch — not print
    // "content.values.eventDate" on somebody's wedding page.
    const editor = grapesjs.init({
      headless: true,
      ...HEADLESS_RENDER_OPTIONS,
      dataSources: [{ id: "content", records: [{ id: "values" }] }],
      projectData: {
        dataSources: [{ id: "content", records: [{ id: "values" }] }],
        pages: [
          {
            frames: [
              {
                component: {
                  type: "wrapper",
                  components: [
                    { tagName: "div", attributes: { "data-target-at": resolver } },
                  ],
                },
              },
            ],
          },
        ],
      },
    } as never);

    const html = editor.getHtml();
    expect(html).toContain('data-target-at=""');
    expect(html).not.toContain("content.values");
  });

  /**
   * ⚠️ THE FENCE. This asserts the *broken* behaviour deliberately.
   *
   * If this test starts failing, GrapesJS has fixed `initClasses` and the rule this
   * file exists to enforce can be relaxed — check the other cases still pass, then
   * delete the rule from the block docblocks rather than leaving a stale warning.
   */
  it("is DESTROYED by attributes.class on the same node", () => {
    const editor = headless({
      tagName: "div",
      attributes: { class: ["srg-countdown", "p-4"], "data-target-at": resolver },
    });

    // The HTML is still correct, which is exactly why this is invisible in review,
    // in a smoke test, and on a published page.
    expect(editor.getHtml()).toContain(`data-target-at="${EVENT_DATE}"`);

    // And the saved document has baked the literal. The binding is gone.
    expect(saved(editor)).toContain(`"data-target-at":"${EVENT_DATE}"`);
  });

  it("survives when classes live in the `classes` key", () => {
    const editor = headless({
      tagName: "div",
      classes: ["srg-countdown", "p-4"],
      attributes: { "data-target-at": resolver },
    });

    expect(editor.getHtml()).toContain(`data-target-at="${EVENT_DATE}"`);
    expect(saved(editor)).toContain("data-variable");
    expect(saved(editor)).not.toContain(`"data-target-at":"${EVENT_DATE}"`);
    // The classes are really applied — this is not passing by dropping them.
    expect(editor.getHtml()).toContain("srg-countdown");
  });

  it("resolves per row inside a data-collection", () => {
    /**
     * What *Add to calendar* needs: each rendered row carrying its own row's value
     * on an anchor, so the script reads one element and never walks the row.
     *
     * `variableType: "currentItem"` scopes the resolver to the row being rendered;
     * `path` is a **column** name, not a data-source path.
     */
    const AGENDA = [
      { title: "Akad", startAt: "2026-11-14T09:00" },
      { title: "Resepsi", startAt: "2026-11-14T11:00" },
      { title: "Unduh Mantu", startAt: "2026-11-15T18:30" },
    ];

    const row = (path: string) => ({
      type: "data-variable",
      collectionId: "agenda",
      variableType: "currentItem",
      path,
      defaultValue: "",
    });

    /**
     * Declared as a schema entry and answered through `contentValues`, which is how
     * a real project is shaped: the designer's field list lives in the schema, the
     * customer's answers arrive at render time. Putting the rows straight into the
     * record instead does not work — `renderProjectData` reseeds the record from the
     * schema, so inline values are overwritten before anything resolves.
     */
    const AGENDA_SCHEMA = {
      type: "json",
      control: "repeater",
      label: "Agenda",
      itemLabel: "Acara",
      fields: [
        { name: "title", type: "string", control: "text", label: "Nama acara" },
        { name: "startAt", type: "date", control: "datetime", label: "Mulai" },
      ],
    };

    const projectData = {
      dataSources: [
        {
          id: "content",
          records: [{ id: "values" }],
          schema: { agenda: AGENDA_SCHEMA },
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
                      collectionId: "agenda",
                      dataSource: {
                        type: "data-variable",
                        path: "content.values.agenda",
                      },
                    },
                    components: [
                      {
                        type: "data-collection-item",
                        components: [
                          {
                            tagName: "a",
                            classes: ["srg-agenda-calendar"],
                            attributes: { "data-agenda-at": row("startAt") },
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
    };

    const { html } = renderProjectData(projectData as never, {
      plugins: [],
      env: "production",
      contentValues: { agenda: AGENDA },
    });

    for (const entry of AGENDA) {
      expect(html).toContain(`data-agenda-at="${entry.startAt}"`);
    }
  });

  /**
   * ⚠️ Why a per-row colour cannot go through a **style**, pinned as behaviour.
   *
   * `avoidInlineStyle` is on, so a style write lands in an `#id` CSS rule — and a
   * `CssRule` has no `collectionsStateMap`, so a `currentItem` resolver in one cannot
   * be per-row. The rows share the template's id, so there is exactly one rule and it
   * holds whichever row resolved last.
   *
   * This is the measurement the whole bound-style design rests on: it is why a
   * repeat-column binding travels as a `data-srg-style-*` **attribute** resolver that
   * `render/bound-styles.ts` hoists, rather than in the style the Style Manager
   * writes for a root binding ([ADR 0038]). If a library change ever made a rule
   * row-aware, this is what would tell us.
   */
  it("⚠️ collapses a per-row resolver in `style` to a single id rule", () => {
    const PALETTE = [{ colour: "#8a9a5b" }, { colour: "#c9a227" }];

    const { html, css } = renderProjectData(
      {
        dataSources: [
          {
            id: "content",
            records: [{ id: "values" }],
            schema: {
              dresscode: {
                type: "json",
                control: "repeater",
                label: "Dresscode",
                fields: [
                  { name: "colour", type: "string", control: "color", label: "Warna" },
                ],
              },
            },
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
                              tagName: "span",
                              style: {
                                "background-color": {
                                  type: "data-variable",
                                  collectionId: "dresscode",
                                  variableType: "currentItem",
                                  path: "colour",
                                  defaultValue: "",
                                },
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
      { plugins: [], env: "production", contentValues: { dresscode: PALETTE } },
    );

    // At most one of the two colours can be in the stylesheet, and no row carries
    // its own — which is the definition of "not per row".
    const painted = PALETTE.filter((row) => css.includes(row.colour));
    expect(painted.length).toBeLessThanOrEqual(1);
    expect(html).not.toContain("#8a9a5b");
  });
});
