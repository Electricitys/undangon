/**
 * The data source ids the platform owns.
 *
 * Two sources are not the designer's to manage: `content` (whose schema *is* the
 * content-field contract, and whose id is baked into every `content.values.*`
 * binding) and `guest` (whose schema is dictated by the guests table, and whose
 * id is baked into every `guest.values.*` binding). Renaming or deleting either
 * would orphan every resolver already placed on the canvas, and bound elements
 * would silently go blank.
 *
 * The list lives here, on its own, for one reason: the Data Sources panel checks
 * it in three separate places. When there was only `content` those were three
 * copies of `id === CONTENT_DS_ID`, and adding a second reserved source would
 * have meant remembering all three — the shape of drift this codebase keeps
 * being bitten by. A module of its own also keeps `content-fields` and
 * `guest-fields` from having to import each other.
 */

/** Reserved source holding the customer's answers to the designer's fields. */
export const CONTENT_DS_ID = "content";

/** Reserved source holding the guest a personalised link is addressed to. */
export const GUEST_DS_ID = "guest";

/**
 * Reserved source holding **nothing but lengths**, for the plain Repeat block.
 *
 * The odd one out, and worth saying why it exists at all. A `data-collection`
 * iterates whatever `em.DataSources.getValue(path)` returns and there is no other
 * channel — a literal array in `dataResolver.dataSource` is read for a `.path`,
 * finds none, and yields zero rows. So an *unbound* repeater, one that repeats for
 * layout rather than over a customer's answers, still needs an array to point at.
 *
 * This source supplies them: one record of `n1 … n12`, each an array of that many
 * empty objects. The contents are never read — only `length` is — and the Repeat
 * block's `count` trait works by pointing at a different key.
 *
 * Unlike the other two it holds no user data and is identical in every project, so
 * it is injected at load/render and stripped on save rather than persisted.
 */
export const REPEAT_DS_ID = "repeat";

export const RESERVED_DATA_SOURCE_IDS = [
  CONTENT_DS_ID,
  GUEST_DS_ID,
  REPEAT_DS_ID,
] as const;

export type ReservedDataSourceId = (typeof RESERVED_DATA_SOURCE_IDS)[number];

/**
 * Whether a source is platform-owned, and therefore read-only in the panel: no
 * rename, no delete, no adding or removing records.
 */
export const isReservedDataSource = (id: unknown): boolean =>
  typeof id === "string" &&
  (RESERVED_DATA_SOURCE_IDS as readonly string[]).includes(id);
