import type { DataRecord } from "grapesjs";

/**
 * Write attributes onto a data record and tell the panels about it.
 *
 * Two lines, but they belong somewhere neutral rather than inside the Data
 * Sources provider's context, because both callers need them and only one of
 * them is inside that provider:
 *
 * - `DataSourceProvider.updateRecord` — the Data Sources record editor.
 * - {@link useRecordField} — used by the Content Fields *Sample* form too, which
 *   renders in a panel that is **not** wrapped in `DataSourceProvider`. Reaching
 *   for the context there threw; mounting a second provider would have meant a
 *   duplicate subscription to every editor data event and a second copy of its
 *   `resources` state, to obtain a function that closes over nothing.
 *
 * The `set` is what the canvas reacts to — GrapesJS' resolver watchers re-resolve
 * any `{type:"data-variable"}` bound to this record, so a bound heading updates as
 * the designer types. The `trigger` is for the React panels, which listen on the
 * collection rather than on individual records.
 */
export const updateDataRecord = (
  record: DataRecord,
  attributes: Record<string, unknown>,
): void => {
  record.set(attributes as never);
  record.collection?.trigger("data");
};
