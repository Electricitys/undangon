"use client";

import {
  createContext,
  FC,
  PropsWithChildren,
  useContext,
  useMemo,
} from "react";
import type { DataRecord } from "grapesjs";
import { updateDataRecord } from "./update-record";

/**
 * Where a bound input's write goes.
 *
 * Almost everywhere the answer is "onto the record", which is why the context's
 * **default value is the plain {@link updateDataRecord} function**. That detail is
 * the whole point: `useRecordField` needs no provider, so the Data Sources record
 * editor and every other consumer are unaffected, and nothing throws when a field
 * renderer is used in a panel that has no data-source context.
 *
 * One surface overrides it. In the Content Fields *Sample* mode, a value is not
 * only the live canvas value — it is also the field's **shipped default**, so it
 * has to reach `schema[name].default` as well. Swapping the writer for that
 * subtree lets the eleven existing field renderers stay untouched and unaware:
 * they still just write a value, and where it lands is the panel's business.
 *
 * The alternative was an effect that diffed the record against the schema and
 * mirrored the difference. It was rejected because a diff has to decide when two
 * values are "the same", and that is exactly where it broke: a repeater's record
 * always holds one blank row while its schema may hold no default, so it wrote on
 * mount unprompted; and clearing a value to `""` never converged, because the
 * schema drops empty defaults, so `""` and absent alternated forever. Writing
 * explicitly removes the comparison, and with it both bugs.
 */
/**
 * Which of the two channels a write belongs to.
 *
 * **`commit: false` — a live keystroke.** Paint the canvas and nothing else: no
 * panel-wide `data` event, no persistence. Cheap enough to run while typing.
 *
 * **`commit: true` — the value is settled** (blur, Enter, or a control that emits
 * one discrete change). Do the expensive, durable half.
 *
 * The distinction exists because in Sample mode the two halves have wildly
 * different costs and only one of them is what the designer is watching. See
 * [ADR 0033]. A writer that has no expensive half — the default
 * {@link updateDataRecord} — honours `commit` by staying quiet on the collection,
 * which is the right behaviour for the Data Sources editor too.
 */
export type RecordWriteMode = { commit?: boolean };

export type RecordWriter = (
  record: DataRecord,
  attributes: Record<string, unknown>,
  mode?: RecordWriteMode,
) => void;

/**
 * The default writer: straight onto the record, notifying the panels only on a
 * commit. `updateDataRecord` cannot be passed directly any more — its third
 * argument is `{ notify }`, and handing it `{ commit: false }` would read as
 * `notify: undefined`, i.e. *notify*, which is the opposite of what is meant.
 */
const writeToRecord: RecordWriter = (record, attributes, mode) =>
  updateDataRecord(record, attributes, { notify: mode?.commit !== false });

const RecordWriterContext = createContext<RecordWriter>(writeToRecord);

export const RecordWriterProvider: FC<
  PropsWithChildren<{ write: RecordWriter }>
> = ({ write, children }) => {
  // Memoised on the caller's function so a new closure per render does not
  // re-run every bound input's write effect.
  const value = useMemo(() => write, [write]);

  return (
    <RecordWriterContext.Provider value={value}>
      {children}
    </RecordWriterContext.Provider>
  );
};

export const useRecordWriter = (): RecordWriter =>
  useContext(RecordWriterContext);
