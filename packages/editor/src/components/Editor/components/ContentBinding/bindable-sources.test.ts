import { describe, expect, it } from "vitest";
import grapesjs, { type Editor } from "grapesjs";
import { CONTENT_DS_ID, CONTENT_RECORD_ID } from "../../../../content-fields";
import { REPEAT_DS_ID } from "../../../../data-sources/reserved";
import { collectSources } from "./bindable-sources";

/**
 * The field list both bind pickers read.
 *
 * ## Why this file exists
 *
 * The **style** picker used to enumerate fields a different way — each record's own
 * `attributes` keys — and got a different, wrong answer. Content fields live in the
 * reserved source's `schema`, and that record is created empty: it only ever gains
 * keys for fields carrying a `default` or a sample value someone typed. So a
 * designer who had just declared a field saw `content → values → ∅` in the style
 * panel while the trait panel listed it immediately. Same editor, same field.
 *
 * These are the first tests either picker has had.
 */

const editorWith = (
  sources: Record<string, unknown>[],
): Editor => {
  const ed = grapesjs.init({
    headless: true,
    pages: [{ frames: [{ component: { type: "wrapper" } }] }],
  } as never);
  for (const source of sources) ed.DataSources.add(source as never);
  return ed;
};

const fieldNames = (ed: Editor, sourceId: string) =>
  collectSources(ed)
    .find((source) => source.id === sourceId)
    ?.records.flatMap((record) => record.fields.map((field) => field.name)) ?? [];

describe("collectSources", () => {
  it("offers a declared field that no record has a value for", () => {
    // The normal state of a fresh content field, and the whole bug.
    const ed = editorWith([
      {
        id: CONTENT_DS_ID,
        records: [{ id: CONTENT_RECORD_ID }],
        schema: { primaryColour: { label: "Primary colour" } },
      },
    ]);

    expect(fieldNames(ed, CONTENT_DS_ID)).toEqual(["primaryColour"]);
  });

  it("labels a field from its schema entry, falling back to its name", () => {
    const ed = editorWith([
      {
        id: CONTENT_DS_ID,
        records: [{ id: CONTENT_RECORD_ID, brideName: "Ayu" }],
        schema: { primaryColour: { label: "Primary colour" } },
      },
    ]);

    const fields = collectSources(ed)[0]!.records[0]!.fields;
    expect(fields.find((f) => f.name === "primaryColour")!.label).toBe(
      "Primary colour",
    );
    // Present on the record but not in the schema — still offerable, unlabelled.
    expect(fields.find((f) => f.name === "brideName")!.label).toBe("brideName");
  });

  it("unions schema keys with record keys, without duplicating", () => {
    const ed = editorWith([
      {
        id: CONTENT_DS_ID,
        records: [{ id: CONTENT_RECORD_ID, shared: "x", onlyRecord: "y" }],
        schema: { shared: {}, onlySchema: {} },
      },
    ]);

    const names = fieldNames(ed, CONTENT_DS_ID);
    expect([...names].sort()).toEqual(["onlyRecord", "onlySchema", "shared"]);
  });

  it("marks the reserved content source, so the picker can list it flat", () => {
    const ed = editorWith([
      { id: CONTENT_DS_ID, records: [{ id: CONTENT_RECORD_ID }], schema: {} },
      { id: "venues", records: [{ id: "r1", name: "Bali" }], schema: {} },
    ]);

    const sources = collectSources(ed);
    expect(sources.find((s) => s.id === CONTENT_DS_ID)!.isContent).toBe(true);
    expect(sources.find((s) => s.id === "venues")!.isContent).toBe(false);
  });

  /**
   * ⚠️ `repeat` holds nothing but lengths — `n1 … n12`, one array of that many empty
   * objects each — so an unbound repeater has an array to point at. They are real
   * record keys, so both pickers used to offer twelve bindable entries called `n1`
   * to `n12`, directly above the fields anyone actually wanted.
   */
  it("excludes the repeat source entirely", () => {
    const ed = editorWith([
      { id: CONTENT_DS_ID, records: [{ id: CONTENT_RECORD_ID }], schema: {} },
      { id: REPEAT_DS_ID, records: [{ id: "r1", n1: [{}], n2: [{}, {}] }] },
    ]);

    expect(collectSources(ed).map((s) => s.id)).toEqual([CONTENT_DS_ID]);
  });

  it("drops GrapesJS' own record bookkeeping keys", () => {
    const ed = editorWith([
      {
        id: CONTENT_DS_ID,
        records: [{ id: CONTENT_RECORD_ID, brideName: "Ayu" }],
        schema: {},
      },
    ]);

    const names = fieldNames(ed, CONTENT_DS_ID);
    expect(names).not.toContain("id");
    expect(names).not.toContain("__p");
  });

  it("gives every field a path a resolver can use as-is", () => {
    const ed = editorWith([
      {
        id: CONTENT_DS_ID,
        records: [{ id: CONTENT_RECORD_ID }],
        schema: { primaryColour: {} },
      },
    ]);

    expect(collectSources(ed)[0]!.records[0]!.fields[0]!.path).toBe(
      `${CONTENT_DS_ID}.${CONTENT_RECORD_ID}.primaryColour`,
    );
  });
});
