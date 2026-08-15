import type { Editor } from "grapesjs";
import {
  CONTENT_DS_ID,
  CONTENT_RECORD_ID,
  contentFieldToSchemaEntry,
  type ContentFieldDef,
} from "../../content-fields";
import { updateDataRecord } from "../../data-sources/update-record";

/**
 * The repeater field the Agenda block binds to, and the code that declares it.
 *
 * ## Why a conventional name rather than a trait
 *
 * `collectionId` **is** the content field's name, and each column resolver's `path`
 * **is** a column name. So a hardcoded repeat only resolves in a project that declares
 * a field with exactly this name and exactly these columns — a convention is the only
 * thing that *can* work here.
 *
 * A trait naming the field was considered and rejected. It would have to rewrite the
 * collection's `collectionId` *and* every column resolver inside the row template, and
 * it still could not invent columns: one designer's repeater is `{title, startAt}` and
 * another's is `{acara, jam}`. Worse, there is no `Traits.addType` registry in this
 * codebase, so it would be a free-text box — and an unresolvable path renders **empty
 * with no error anywhere**, which turns a typo into a section that looks placed and
 * publishes blank. `repeat-blocks.ts` already rejected exactly that design, for exactly
 * those reasons.
 *
 * ## So the block declares the contract it depends on
 *
 * A convention alone is not enough either: a designer drops the block, sees a heading
 * over nothing, and — worse — GrapesJS bakes `#<itemId>{display:none}` into the saved
 * stylesheet for the zero-row collection. `ensureAgendaField` closes that by declaring
 * the field on drop, exactly as the Content Fields panel would if the designer had
 * added it by hand. A block that needs a data shape and can create it beats one that
 * needs a data shape and hopes.
 *
 * Two honest warts, both documented rather than hidden:
 *
 * - The write is not on the UndoManager, so undoing the drop leaves the field declared.
 *   Harmless — it is visible in the panel and one click to delete.
 * - A designer who already has an `acara` repeater gets a second field. Their escape
 *   hatch is to delete the block's list and drop their own `Repeat: acara` inside the
 *   section, which the existing repeat blocks already support.
 */

/** `collectionId` is this name. Changing it is a breaking change for saved documents. */
export const AGENDA_FIELD_NAME = "agenda";

export const AGENDA_FIELD: ContentFieldDef = {
  name: AGENDA_FIELD_NAME,
  type: "json",
  control: "repeater",
  label: "Rangkaian acara",
  itemLabel: "Acara",
  minItems: 1,
  fields: [
    { name: "title", type: "string", control: "text", label: "Nama acara" },
    { name: "startAt", type: "date", control: "datetime", label: "Mulai" },
    { name: "endAt", type: "date", control: "datetime", label: "Selesai" },
    { name: "place", type: "string", control: "text", label: "Lokasi" },
    { name: "note", type: "string", control: "textarea", label: "Catatan" },
  ],
  /**
   * **Two rows, not one and never zero.**
   *
   * Zero bakes `#<id>{display:none}` into the saved stylesheet for the template item.
   * One hits `rebuildChildrenFromCollection`'s early return — the bug that publishes a
   * customer's first row invisible. Two is also simply what an Indonesian wedding has:
   * akad and resepsi.
   */
  default: [
    {
      title: "Akad Nikah",
      startAt: "2026-11-14T09:00",
      endAt: "2026-11-14T10:30",
      place: "Masjid Agung",
      note: "",
    },
    {
      title: "Resepsi",
      startAt: "2026-11-14T11:00",
      endAt: "2026-11-14T14:00",
      place: "Gedung Serbaguna",
      note: "",
    },
  ],
};

/**
 * Declares `agenda` on the reserved `content` source, if the project has not got it.
 *
 * **Never overwrites an existing field.** A designer who relabelled the columns, or a
 * customer who filled in their real schedule, keeps what they have — this only fills a
 * gap.
 *
 * Called from `block:drag:stop`, which is a BlockManager event and therefore fires only
 * in the editor. Nothing on the render path can reach it, so there is no `headless`
 * sniffing and no way for it to touch a published page.
 */
export const ensureAgendaField = (editor: Editor): void => {
  const source = editor.DataSources.get(CONTENT_DS_ID);
  if (!source) return;

  const raw = source.get("schema");
  const schema =
    raw && typeof raw === "object" ? { ...(raw as Record<string, unknown>) } : {};

  if (schema[AGENDA_FIELD_NAME]) return;

  schema[AGENDA_FIELD_NAME] = contentFieldToSchemaEntry(AGENDA_FIELD);
  // Full `set`, not a merge — the same reasoning as the panel's `commit`.
  source.set("schema", schema as never);
  source.trigger("data");

  // Seed the record too, or the canvas renders the collection with no rows and mints
  // the `display:none` rule this whole function exists to avoid.
  const record =
    source.getRecord(CONTENT_RECORD_ID) ??
    source.addRecord({ id: CONTENT_RECORD_ID });

  if (record && record.get(AGENDA_FIELD_NAME) === undefined) {
    updateDataRecord(record, { [AGENDA_FIELD_NAME]: AGENDA_FIELD.default });
  }
};
