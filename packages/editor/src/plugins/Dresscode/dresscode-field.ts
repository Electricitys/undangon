import type { Editor } from "grapesjs";
import {
  CONTENT_DS_ID,
  CONTENT_RECORD_ID,
  contentFieldToSchemaEntry,
  type ContentFieldDef,
} from "../../content-fields";
import { updateDataRecord } from "../../data-sources/update-record";

/**
 * The repeater field the Dresscode block binds to, and the code that declares it.
 *
 * The convention argument is `plugins/Agenda/agenda-field.ts`'s, unchanged and worth
 * reading there: `collectionId` **is** the content field's name and each column
 * resolver's `path` **is** a column name, so a hardcoded repeat only resolves against a
 * field of exactly this shape. A trait naming the field cannot invent columns, and an
 * unresolvable path renders empty with no error anywhere — which turns a typo into a
 * section that looks placed and publishes blank.
 *
 * The two warts are the same two, and equally deliberate: the declaring write is not on
 * the UndoManager, so undoing the drop leaves the field declared (visible in the panel,
 * one click to delete); and a designer who already has a colour repeater gets a second
 * field, whose escape hatch is to delete this list and drop their own
 * `Dresscode: <label>` entry inside the section.
 */

export const DRESSCODE_FIELD_NAME = "dresscode";

/** Column names, exported because the row template's resolvers are keyed on them. */
export const DRESSCODE_COLOUR_COLUMN = "colour";
export const DRESSCODE_LABEL_COLUMN = "name";

export const DRESSCODE_FIELD: ContentFieldDef = {
  name: DRESSCODE_FIELD_NAME,
  type: "json",
  control: "repeater",
  label: "Dresscode",
  itemLabel: "Warna",
  group: "Acara",
  minItems: 1,
  fields: [
    {
      name: DRESSCODE_COLOUR_COLUMN,
      type: "string",
      control: "color",
      label: "Warna",
    },
    {
      name: DRESSCODE_LABEL_COLUMN,
      type: "string",
      control: "text",
      label: "Nama warna",
      placeholder: "Sage",
    },
  ],
  /**
   * ⚠️ **Three rows, and never fewer than two.** The same measured trap as the
   * agenda's default: a collection with **zero** rows makes GrapesJS bake
   * `#<itemId>{display:none}` into the saved stylesheet, and with **one** row
   * `rebuildChildrenFromCollection` takes an early return that leaves the customer's
   * first row published invisible. Three also reads as a palette rather than an
   * accident, which is what a designer needs to style against.
   */
  default: [
    { [DRESSCODE_COLOUR_COLUMN]: "#8a9a5b", [DRESSCODE_LABEL_COLUMN]: "Sage" },
    { [DRESSCODE_COLOUR_COLUMN]: "#c9a227", [DRESSCODE_LABEL_COLUMN]: "Emas" },
    {
      [DRESSCODE_COLOUR_COLUMN]: "#7d5a5a",
      [DRESSCODE_LABEL_COLUMN]: "Dusty rose",
    },
  ],
};

/**
 * Declares `dresscode` on the reserved `content` source, if the project has not got it.
 *
 * **Never overwrites an existing field**: a designer who relabelled the columns, or a
 * customer who chose their real palette, keeps what they have.
 *
 * Called from `block:drag:stop` — a BlockManager event, so it fires only in the editor
 * and nothing on the render path can reach it.
 */
export const ensureDresscodeField = (editor: Editor): void => {
  const source = editor.DataSources.get(CONTENT_DS_ID);
  if (!source) return;

  const raw = source.get("schema");
  const schema =
    raw && typeof raw === "object"
      ? { ...(raw as Record<string, unknown>) }
      : {};

  if (schema[DRESSCODE_FIELD_NAME]) return;

  schema[DRESSCODE_FIELD_NAME] = contentFieldToSchemaEntry(DRESSCODE_FIELD);
  // Full `set`, not a merge — the same reasoning as the panel's `commit`.
  source.set("schema", schema as never);
  source.trigger("data");

  // Seed the record too, or the canvas renders a zero-row collection and mints the
  // `display:none` rule this whole function exists to avoid.
  const record =
    source.getRecord(CONTENT_RECORD_ID) ??
    source.addRecord({ id: CONTENT_RECORD_ID });

  if (record && record.get(DRESSCODE_FIELD_NAME) === undefined) {
    updateDataRecord(record, {
      [DRESSCODE_FIELD_NAME]: DRESSCODE_FIELD.default,
    });
  }
};
