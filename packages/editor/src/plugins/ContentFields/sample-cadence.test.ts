import { describe, expect, it, vi } from "vitest";
import grapesjs, { type DataRecord, type Editor } from "grapesjs";
import { HEADLESS_RENDER_OPTIONS } from "../../components/Editor/constants/default-options";
import {
  contentFieldsFromSchema,
  editorContentFields,
  readContentFields,
} from "../../content-fields";
import { updateDataRecord } from "../../data-sources/update-record";
import { commitOnFor } from "../DataSources/data-source-manager/fields/commit-cadence";
import { rowsMoved, rowsWithCell, withSchemaDefault } from "./sample-values";

/**
 * The two-channel write, and the read that made it necessary — [ADR 0033].
 *
 * There is no jsdom in this package, so the React layer is deliberately thin
 * enough to read and this file exercises the mechanism underneath it: the reader
 * the listeners call, the notify flag that decides whether a write wakes the
 * panels, and the classification both surfaces share.
 */

const SCHEMA = {
  brideName: { type: "string", control: "text", label: "Bride" },
  seats: { type: "number", control: "number", label: "Seats" },
  gallery: {
    type: "json",
    control: "repeater",
    label: "Gallery",
    itemLabel: "Photo",
    order: 2,
    fields: [{ name: "caption", type: "string", control: "text", label: "Caption" }],
  },
  venue: { type: "string", control: "text", label: "Venue", group: "Where" },
} as const;

const open = (): Editor =>
  grapesjs.init({
    headless: true,
    ...HEADLESS_RENDER_OPTIONS,
    projectData: {
      dataSources: [
        {
          id: "content",
          records: [{ id: "values", brideName: "Ayu" }],
          schema: structuredClone(SCHEMA),
        },
      ],
      pages: [{ frames: [{ component: { type: "wrapper" } }] }],
    },
  } as never);

const contentRecord = (editor: Editor): DataRecord =>
  editor.DataSources.get("content")!.getRecord("values")!;

describe("reading the designer's fields", () => {
  /**
   * The claim the whole optimisation rests on: the cheap reader and the expensive
   * one return the same thing. If they ever diverge, the panel and the published
   * page disagree about what fields exist — so this is the fence, not a nicety.
   */
  it("agrees with the read through the whole project", () => {
    const editor = open();

    expect(editorContentFields(editor)).toEqual(
      readContentFields(editor.getProjectData()),
    );
  });

  it("still agrees after a schema write, which is when it matters", () => {
    const editor = open();
    const ds = editor.DataSources.get("content")!;

    ds.set(
      "schema",
      withSchemaDefault(
        ds.get("schema") as Record<string, unknown>,
        "brideName",
        "Ayu",
      ) as never,
    );

    expect(editorContentFields(editor)).toEqual(
      readContentFields(editor.getProjectData()),
    );
    expect(
      editorContentFields(editor).find((f) => f.name === "brideName")?.default,
    ).toBe("Ayu");
  });

  it("keeps order, groups and a repeater's columns", () => {
    // Everything the panel renders from — a cheap reader that dropped any of it
    // would look like it worked until a form was actually laid out.
    const editor = open();
    const fields = editorContentFields(editor);

    expect(fields.map((f) => f.name)).toEqual(
      readContentFields(editor.getProjectData()).map((f) => f.name),
    );
    expect(fields.find((f) => f.name === "venue")?.group).toBe("Where");
    expect(fields.find((f) => f.name === "gallery")?.fields).toHaveLength(1);
  });

  it("yields nothing when there is no content source, rather than throwing", () => {
    const editor = grapesjs.init({
      headless: true,
      ...HEADLESS_RENDER_OPTIONS,
    } as never);

    expect(editorContentFields(editor)).toEqual([]);
    expect(contentFieldsFromSchema(undefined)).toEqual([]);
  });
});

describe("a record write", () => {
  /**
   * The heart of it. `DataResolverListener.listenToDataVariable` subscribes to the
   * *record's* own `change` event, so the canvas re-resolves from `record.set`
   * alone — and the collection's `data` event, which is what wakes every React
   * panel, is optional. That is what lets a keystroke paint the canvas without
   * paying for the panels.
   */
  it("does not wake the panels when it is only live", () => {
    const editor = open();
    const record = contentRecord(editor);
    const onData = vi.fn();
    const onChange = vi.fn();
    record.collection?.on("data", onData);
    record.on("change", onChange);

    updateDataRecord(record, { brideName: "Sari" }, { notify: false });

    // The canvas' channel fired; the panels' did not.
    expect(onChange).toHaveBeenCalled();
    expect(onData).not.toHaveBeenCalled();
    expect(record.get("brideName")).toBe("Sari");
  });

  it("wakes them on a commit", () => {
    const editor = open();
    const record = contentRecord(editor);
    const onData = vi.fn();
    record.collection?.on("data", onData);

    updateDataRecord(record, { brideName: "Sari" });

    expect(onData).toHaveBeenCalledTimes(1);
  });

  it("resolves a bound component from the live write alone", () => {
    // The claim stated positively: no `data` event, and the binding still updates.
    const editor = open();
    const [bound] = editor.Pages.getSelected()!
      .getMainComponent()
      .append({
        type: "text",
        editable: false,
        content: {
          type: "data-variable",
          path: "content.values.brideName",
          defaultValue: "",
        },
      } as never);

    expect(editor.getHtml()).toContain("Ayu");

    updateDataRecord(contentRecord(editor), { brideName: "Sari" }, { notify: false });

    expect(bound!.get("content")).toBe("Sari");
    expect(editor.getHtml()).toContain("Sari");
  });
});

describe("the live channel and the durable one", () => {
  /**
   * ⚠️ The bug this refactor shipped with, kept as a test because it is invisible
   * from the outside: the canvas looked right and nothing persisted.
   *
   * A live write puts the value on the record without committing it. So from that
   * moment the record and the draft **agree**, and any "has this changed?" check
   * measured against the record concludes no — and the schema `default`, the whole
   * durable half, is never written. Dirtiness has to be measured against the last
   * *committed* value, which is what `useRecordField` and `SampleControl` both do.
   */
  it("still owes a schema write after the record already matches", () => {
    const editor = open();
    const ds = editor.DataSources.get("content")!;
    const record = contentRecord(editor);

    // Live: canvas only.
    updateDataRecord(record, { brideName: "Sari" }, { notify: false });

    expect(record.get("brideName")).toBe("Sari");
    // The trap: the record agrees with what was typed…
    expect(record.get("brideName")).toBe("Sari");
    // …while the durable half has not happened.
    expect(
      editorContentFields(editor).find((f) => f.name === "brideName")?.default,
    ).toBeUndefined();

    // Commit, as blur does.
    ds.set(
      "schema",
      withSchemaDefault(
        ds.get("schema") as Record<string, unknown>,
        "brideName",
        "Sari",
      ) as never,
    );

    expect(
      editorContentFields(editor).find((f) => f.name === "brideName")?.default,
    ).toBe("Sari");
  });
});

describe("the commit classification", () => {
  /**
   * Single-sourced, because Sample mode has two kinds of input and only one of
   * them can go through `recordBound`. Two hand-written lists would drift on the
   * day a control is added — so the test is on the function, and both surfaces
   * call it.
   */
  it("streams what is typed and settles what is picked", () => {
    (["text", "textarea", "url", "number", "color", "image", "select"] as const).forEach(
      (control) => expect(commitOnFor(control)).toBe("blur"),
    );
    (["boolean", "date", "datetime"] as const).forEach((control) =>
      expect(commitOnFor(control)).toBe("change"),
    );
  });

  it("treats an unknown control as typed, which is the safe default", () => {
    // A stream misclassified as discrete writes the schema per keystroke — the
    // exact regression this whole change exists to remove. The other way round
    // costs one idle timer.
    expect(commitOnFor("repeater")).toBe("blur");
  });
});

describe("a repeater cell", () => {
  /**
   * ⚠️ **Two silent data-loss bugs lived here**, and both came from giving a cell
   * the debounced live/commit split that a scalar field uses.
   *
   * A cell is identified by *(row index, column)* — rows have no stable id — so a
   * queued write and a structural change to the array are conflicting edits with
   * no correct resolution. These tests pin the property that removes the conflict
   * rather than racing it: **a cell's write is durable by the time the change
   * handler returns**, so any structural change that follows reads a record that
   * already contains it.
   */
  it("commits immediately, so nothing is left queued", () => {
    const editor = open();
    const ds = editor.DataSources.get("content")!;
    const record = contentRecord(editor);
    const rows = [{ caption: "one" }, { caption: "two" }];
    record.set({ gallery: rows } as never);

    // What `SampleControl` -> `SampleRepeaterField` -> `setSampleValue` does for
    // one keystroke in row 2's caption.
    const next = rowsWithCell(rows, 1, "caption", "twoX");
    updateDataRecord(record, { gallery: next });
    ds.set(
      "schema",
      withSchemaDefault(ds.get("schema") as Record<string, unknown>, "gallery", next) as never,
    );

    // In the record…
    expect((record.get("gallery") as { caption: string }[])[1]!.caption).toBe("twoX");
    // …and durable, so a reorder or a delete next reads the real array.
    const stored = editorContentFields(editor).find((f) => f.name === "gallery")
      ?.default as { caption: string }[];
    expect(stored[1]!.caption).toBe("twoX");
  });

  it("keeps a reorder and a cell edit from destroying each other", () => {
    // The exact scenario that broke: edit row 2, then move it up. With the edit
    // already durable, the move operates on the edited array — so both survive.
    const editor = open();
    const record = contentRecord(editor);
    const rows = [{ caption: "one" }, { caption: "two" }];
    record.set({ gallery: rows } as never);

    const edited = rowsWithCell(rows, 1, "caption", "twoX");
    updateDataRecord(record, { gallery: edited });

    const current = record.get("gallery") as { caption: string }[];
    const moved = rowsMoved(current, 1, -1);
    updateDataRecord(record, { gallery: moved });

    expect(
      (record.get("gallery") as { caption: string }[]).map((r) => r.caption),
    ).toEqual(["twoX", "one"]);
  });
});
