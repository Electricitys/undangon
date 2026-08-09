/**
 * Guest fields — the second reserved data source.
 *
 * A published invitation opened as `/i/<slug>?to=<code>` knows *who is reading
 * it*. Those details are injected as a data source called `guest`, so a designer
 * writes "Kepada {guest.values.name}" using exactly the binding UI they already
 * use for content fields — the picker enumerates every data source, so this
 * needed no new editor surface at all.
 *
 *     guest.values.<field>
 *       └─ data.dataSources[{ id: "guest" }].records[{ id: "values" }][field]
 *
 * ## Why the schema is fixed, and platform-owned
 *
 * Content fields are *authored*: the designer decides what a customer must
 * supply. Guest fields are the opposite — they are whatever the guests table
 * stores, so the vocabulary is decided by the backend and a designer can only
 * bind to it. That is why this list is a constant here rather than something read
 * out of the project JSON, and why the `guest` source is locked in the Data
 * Sources panel: renaming or deleting it would orphan every binding on the canvas
 * with no way to recover the path.
 *
 * ## Rendering when nobody is named
 *
 * Most views of a published invitation have no `?to=` at all — the host also
 * shares one plain link. So the record is always present and always populated,
 * with **empty strings** where a real guest would have values. That is what makes
 * an ungreeted page degrade to "Kepada " rather than to a literal `{{name}}` or a
 * crash, and it matches the rule content fields already follow: an unresolvable
 * binding renders empty, never literal.
 *
 * Pure and dependency-free (no React, no `grapesjs`), like `../content-fields`,
 * so `apps/api` and server components can both import it.
 */

import {
  findSourceIndex,
  isPlainRecord,
  upsertDataRecord,
  type ProjectDataLike,
} from "../content-fields/data-source";
import { GUEST_DS_ID } from "../data-sources/reserved";

export { GUEST_DS_ID } from "../data-sources/reserved";

/** Reserved record id within `GUEST_DS_ID`. */
export const GUEST_RECORD_ID = "values";

/**
 * What a designer may bind to. `label` is what the binding picker shows.
 *
 * `link` and `code` are here because a designer will want a "buka undangan"
 * button or a QR image that points at the reader's own personalised URL, and
 * making them compose that by hand would mean leaking the URL shape into every
 * template.
 */
export const GUEST_FIELDS: readonly {
  name: string;
  label: string;
  type: "string" | "number";
}[] = [
  { name: "name", label: "Guest name", type: "string" },
  { name: "salutation", label: "Salutation", type: "string" },
  { name: "greeting", label: "Salutation + name", type: "string" },
  { name: "seats", label: "Seats allotted", type: "number" },
  { name: "code", label: "Guest code", type: "string" },
  { name: "link", label: "Personalised link", type: "string" },
  { name: "rsvpStatus", label: "RSVP status", type: "string" },
];

/** The GrapesJS `schema` entry for the reserved source. */
export const GUEST_SCHEMA: Record<string, Record<string, unknown>> =
  Object.fromEntries(
    GUEST_FIELDS.map((field) => [
      field.name,
      { type: field.type, label: field.label, readOnly: true },
    ]),
  );

/** The binding path a component should reference for `name`. */
export const guestFieldPath = (name: string): string =>
  `${GUEST_DS_ID}.${GUEST_RECORD_ID}.${name}`;

/**
 * The shape the render path supplies. Every key optional — the API projection is
 * whitelisted and a field may legitimately be absent — but every key ends up
 * present in the record, as an empty string, so bindings never resolve to
 * `undefined`.
 */
export type GuestValues = {
  name?: string | null;
  salutation?: string | null;
  seats?: number | null;
  code?: string | null;
  link?: string | null;
  rsvpStatus?: string | null;
};

/**
 * Builds the record, filling every declared field.
 *
 * `greeting` is derived rather than stored: "Bapak Budi" when there is a
 * salutation, plain "Budi" when there is not. Doing it here means a designer
 * binds one field instead of placing two elements and living with the stray space
 * that appears for every guest who has no honorific — which, in Indonesian
 * invitations, is most of the friends and none of the relatives.
 */
export const guestRecord = (
  guest?: GuestValues | null,
): Record<string, unknown> => {
  const name = guest?.name?.trim() ?? "";
  const salutation = guest?.salutation?.trim() ?? "";

  return {
    name,
    salutation,
    greeting: [salutation, name].filter(Boolean).join(" "),
    seats: guest?.seats ?? "",
    code: guest?.code ?? "",
    link: guest?.link ?? "",
    rsvpStatus: guest?.rsvpStatus ?? "",
  };
};

/**
 * Replaces the reserved `guest` record, returning a NEW project object.
 *
 * The mirror of `withContentValues`, and it runs in the same place — inside
 * `renderProjectData`, before `grapesjs.init` — so every public route agrees by
 * construction rather than by four call sites remembering to do the same thing.
 *
 * Called unconditionally, including with `null`: see the note above about why an
 * unaddressed page still gets a fully populated record.
 */
export function withGuestValues<T>(
  projectData: T,
  guest?: GuestValues | null,
): T {
  return upsertDataRecord(projectData, {
    sourceId: GUEST_DS_ID,
    recordId: GUEST_RECORD_ID,
    values: guestRecord(guest),
    fallbackSchema: GUEST_SCHEMA,
  });
}

/**
 * A stand-in guest for the **editor canvas**.
 *
 * Without it, a designer who binds "Kepada {guest.values.greeting}" sees an empty
 * line and has nothing to lay out around — the values only arrive on a
 * personalised link, which does not exist while you are designing. Obvious
 * placeholder text rather than a plausible name, so nobody mistakes it for real
 * data or ships it as copy.
 */
export const SAMPLE_GUEST: GuestValues = {
  name: "Nama Tamu",
  salutation: "Bapak/Ibu",
  seats: 2,
  code: "contohkode",
  link: "https://undangon.id/i/contoh?to=contohkode",
  rsvpStatus: "pending",
};

/**
 * Removes the reserved `guest` source entirely, returning a NEW project object.
 *
 * Used on the **write** path, and it removes rather than resets — the opposite of
 * `withoutContentValues`, deliberately. The `content` source has to survive a
 * save because its schema *is* the designer's authored field list; `guest`'s
 * schema is platform-owned and re-seeded from `GUEST_SCHEMA` on every load, so
 * persisting it would only bake a copy that goes stale the day a field is added
 * to the guests table.
 *
 * Bindings are unaffected: a `{type:"data-variable", path}` resolver lives on the
 * component and references the path as a string, so it survives the source not
 * being stored.
 */
export function withoutGuestValues<T>(projectData: T): T {
  if (!isPlainRecord(projectData)) return projectData;

  const pd = projectData as ProjectDataLike;
  const index = findSourceIndex(pd, GUEST_DS_ID);
  if (index < 0) return projectData;

  const sources = pd.dataSources!.filter((_, i) => i !== index);
  return { ...pd, dataSources: sources } as T;
}
