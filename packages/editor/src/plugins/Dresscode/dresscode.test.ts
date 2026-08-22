import { describe, expect, it } from "vitest";
import grapesjs, { type Editor } from "grapesjs";
import { renderProjectData } from "../../render/render-project-data";
import { CONTENT_DS_ID, readContentFields } from "../../content-fields";
import { dresscodeRepeatDefinition } from "../ContentFields/repeat-blocks";
import { GjsPluginDresscodeBlock, DRESSCODE_BLOCK_ID } from "./grapesjs-plugin";
import {
  DRESSCODE_FIELD,
  DRESSCODE_FIELD_NAME,
  ensureDresscodeField,
} from "./dresscode-field";
import { dresscodeSection } from "./definitions";

/**
 * The dresscode section, headless.
 *
 * Headless is the point rather than a convenience: it is the environment
 * `renderProjectData` builds, so these assertions are about the *published* page.
 *
 * The claim is that a swatch publishes with **no JavaScript and no plugin**: the
 * colour is a `data-srg-style-*` attribute resolver that `renderProjectData` hoists
 * into a real declaration in its own `getHtml` call, so nothing has to be registered
 * for a page to carry it ([ADR 0038]). Every render below passes `plugins: []` for
 * that reason — including the block's own plugin, which contributes only a Blocks
 * entry the render path never reaches.
 */

const PALETTE = [
  { colour: "#8a9a5b", name: "Sage" },
  { colour: "#c9a227", name: "Emas" },
  { colour: "#7d5a5a", name: "Dusty rose" },
];

const paletteField = () =>
  readContentFields({
    dataSources: [
      {
        id: "content",
        records: [],
        schema: {
          [DRESSCODE_FIELD_NAME]: {
            type: "json",
            control: "repeater",
            label: "Dresscode",
            fields: [
              { name: "colour", type: "string", control: "color", label: "Warna" },
              { name: "name", type: "string", control: "text", label: "Nama" },
            ],
          },
        },
      },
    ],
  })[0]!;

const publish = (rows: Record<string, unknown>[]) =>
  renderProjectData(
    {
      dataSources: [
        {
          id: "content",
          records: [{ id: "values" }],
          schema: {
            [DRESSCODE_FIELD_NAME]: {
              type: "json",
              control: "repeater",
              label: "Dresscode",
              fields: [
                { name: "colour", type: "string", control: "color", label: "Warna" },
                { name: "name", type: "string", control: "text", label: "Nama" },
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
                  dresscodeSection([dresscodeRepeatDefinition(paletteField())]),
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
      contentValues: { [DRESSCODE_FIELD_NAME]: rows },
    },
  );

const editorWith = (): Editor => {
  const ed = grapesjs.init({
    headless: true,
    pages: [{ frames: [{ component: { type: "wrapper" } }] }],
    plugins: [GjsPluginDresscodeBlock],
  } as never);
  // Added rather than passed as an init option: the `dataSources` option is read
  // from project data, and a headless editor built without one has no reserved
  // source at all — which is also the state `ensureDresscodeField` guards against.
  ed.DataSources.add({
    id: CONTENT_DS_ID,
    records: [{ id: "values" }],
    schema: {},
  } as never);
  return ed;
};

describe("a published dresscode", () => {
  it("paints every row its own colour, with zero plugins loaded", () => {
    const { html } = publish(PALETTE);

    for (const row of PALETTE) {
      expect(html).toContain(`background-color:${row.colour}`);
      expect(html).toContain(row.name);
    }
    // And the marker never reaches a guest.
    expect(html).not.toContain("data-srg-style");
  });

  it("needs no script", () => {
    const { html } = publish(PALETTE);

    // The colour is computed at render time, so a guest with JavaScript switched off
    // sees the same palette. `dresscode.e2e.spec.ts` asserts that in a real browser.
    expect(html).not.toContain("<script");
  });

  /**
   * An empty colour publishes **no declaration at all**, so the swatch is
   * transparent and its border is what reads as "not chosen yet".
   *
   * That is the normal state of a new row rather than an edge case: `defaultValue`
   * fires only for a *missing* key, and `repeaterRowDefaults` seeds a blank column as
   * `""`. Emitting `background-color:` with nothing after it would be an invalid
   * declaration; emitting nothing is the honest answer.
   */
  it("emits no background at all for a row with no colour", () => {
    const { html } = publish([{ colour: "", name: "Belum dipilih" }]);

    expect(html).toContain("Belum dipilih");
    expect(html).not.toContain("background-color");
  });

});

describe("the Dresscode block", () => {
  it("registers one Blocks entry", () => {
    const ed = editorWith();

    expect(
      ed.BlockManager.getAll().models.map((b) => String(b.getId())),
    ).toContain(DRESSCODE_BLOCK_ID);
  });

  it("declares the field it binds to, with rows already in it", () => {
    const ed = editorWith();

    ensureDresscodeField(ed);

    const source = ed.DataSources.get(CONTENT_DS_ID)!;
    const schema = source.get("schema") as Record<string, unknown>;
    expect(schema[DRESSCODE_FIELD_NAME]).toBeTruthy();

    const rows = source.getRecord("values")!.get(DRESSCODE_FIELD_NAME);
    // ⚠️ Never fewer than two: zero rows bakes `#id{display:none}` into the saved
    // stylesheet, and one hits `rebuildChildrenFromCollection`'s early return, which
    // publishes the customer's first row invisible.
    expect(Array.isArray(rows) && rows.length).toBeGreaterThan(1);
  });

  it("never overwrites a field the designer already has", () => {
    const ed = editorWith();
    const source = ed.DataSources.get(CONTENT_DS_ID)!;
    source.set("schema", { [DRESSCODE_FIELD_NAME]: { label: "Mine" } } as never);

    ensureDresscodeField(ed);

    const schema = source.get("schema") as Record<string, { label: string }>;
    expect(schema[DRESSCODE_FIELD_NAME]!.label).toBe("Mine");
  });

  it("ships a default whose colours are real, so a drop looks like a palette", () => {
    for (const row of DRESSCODE_FIELD.default as Record<string, string>[]) {
      expect(row.colour).toMatch(/^#[0-9a-f]{6}$/i);
      expect(row.name).toBeTruthy();
    }
  });
});
