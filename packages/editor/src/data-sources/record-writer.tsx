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
export type RecordWriter = (
  record: DataRecord,
  attributes: Record<string, unknown>,
) => void;

const RecordWriterContext = createContext<RecordWriter>(updateDataRecord);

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
