import type { DataRecord } from "grapesjs";

/** How loudly a record write announces itself. */
export type RecordWriteOptions = {
  /**
   * Whether to fire the collection's `data` event, which is what wakes every
   * React panel subscribed to it.
   *
   * `true` — the default, and what a *committed* edit does. `false` for a live
   * keystroke: see the note below on why the canvas does not need it.
   */
  notify?: boolean;
};

/**
 * Write attributes onto a data record and, by default, tell the panels about it.
 *
 * Two lines, but they belong somewhere neutral rather than inside the Data
 * Sources provider's context, because both callers need them and only one of
 * them is inside that provider:
 *
 * - `DataSourceProvider.updateRecord` — the Data Sources record editor.
 * - `useRecordField` — used by the Content Fields *Sample* form too, which
 *   renders in a panel that is **not** wrapped in `DataSourceProvider`. Reaching
 *   for the context there threw; mounting a second provider would have meant a
 *   duplicate subscription to every editor data event and a second copy of its
 *   `resources` state, to obtain a function that closes over nothing.
 *
 * ## The two lines do different jobs, and that is now load-bearing
 *
 * **`record.set` is what the canvas reacts to, on its own.** GrapesJS'
 * `DataResolverListener` subscribes to the *record's* `change` event
 * (`createListener(dr, 'change')` in `listenToDataVariable`), so every
 * `{type:"data-variable"}` bound to this record re-resolves from the `set` alone.
 * A bound heading updates as the designer types with no help from the line below.
 *
 * **`collection.trigger("data")` is only for the React panels**, which listen on
 * the collection rather than on individual records — and it is *expensive*, because
 * of what those panels then do. Firing it per keystroke was the Sample-mode lag
 * ([ADR 0033]).
 *
 * Hence `notify`. A live keystroke writes with `notify: false` and the commit on
 * blur writes with the default `true`.
 *
 * ⚠️ **`notify: false` does not put every panel to sleep**, and an earlier version
 * of this note claimed it did. `sample-content.tsx` subscribes to the *record's*
 * own `change`, which Backbone fires either way, so the Sample form still
 * re-renders on each live write. What `notify: false` actually skips is the
 * collection-wide `data` event and therefore `editorContentFields`,
 * `syncRepeatBlocks` and the provider's field diff — which is where the cost was
 * ([ADR 0033]), but it is a narrower claim than "panels stay asleep".
 */
export const updateDataRecord = (
  record: DataRecord,
  attributes: Record<string, unknown>,
  { notify = true }: RecordWriteOptions = {},
): void => {
  record.set(attributes as never);
  if (notify) record.collection?.trigger("data");
};
