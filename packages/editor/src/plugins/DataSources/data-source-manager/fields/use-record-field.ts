import { useCallback, useEffect, useRef, useState } from "react";
import { useEditorMaybe } from "@grapesjs/react";
import type { DataRecord } from "grapesjs";
import { useDataSource } from "../provider";

/**
 * Two-way binding between an input and one field on a GrapesJS `DataRecord`.
 *
 * Every field renderer previously reimplemented this, and all of them shared the
 * same two bugs:
 *
 * 1. They listened for `record.on("change:value")`. A record's attributes are
 *    keyed by *field name*, so there is no `value` attribute and that event never
 *    fired — external changes never reached the input.
 * 2. The debounce effect omitted `name` from its dependencies, so a renderer
 *    reused across columns could write to the wrong field.
 *
 * Writes are debounced (records drive live canvas re-renders, so every keystroke
 * would otherwise repaint). Inbound updates are ignored while the input is
 * focused, and while a write is still in flight, so the user's typing is never
 * yanked out from under them.
 */
export function useRecordField<T = string>(
  record: DataRecord,
  name: string,
  { debounceMs = 400, empty = "" as unknown as T } = {},
) {
  const editor = useEditorMaybe();
  const { updateRecord } = useDataSource();

  const read = useCallback((): T => {
    const value = record.get(name);
    return (value === undefined || value === null ? empty : value) as T;
  }, [record, name, empty]);

  const [value, setValue] = useState<T>(read);
  const isEditing = useRef(false);
  const pending = useRef(false);

  // Pull external changes in. `data:path:<source>.<record>.<field>` is the real
  // per-field event; the record's own `change` covers a wholesale replace.
  useEffect(() => {
    const sync = () => {
      if (isEditing.current || pending.current) return;
      setValue(read());
    };

    // `getPath('field')` yields `SOURCE_ID.RECORD_ID.field` — exactly the suffix
    // the per-field event is namespaced by.
    const path = (() => {
      try {
        return `data:path:${record.getPath(name)}`;
      } catch {
        return null;
      }
    })();

    record.on("change", sync);
    if (editor && path) editor.on(path, sync);
    sync();

    return () => {
      record.off("change", sync);
      if (editor && path) editor.off(path, sync);
    };
  }, [editor, record, name, read]);

  // Push local edits out, debounced.
  useEffect(() => {
    if (value === read()) {
      pending.current = false;
      return;
    }
    pending.current = true;
    const timeout = setTimeout(() => {
      updateRecord(record, { [name]: value });
      pending.current = false;
    }, debounceMs);

    return () => clearTimeout(timeout);
  }, [value, record, name, read, updateRecord, debounceMs]);

  /** Spread onto the input to suppress inbound sync while the user types. */
  const focusProps = {
    onFocus: () => {
      isEditing.current = true;
    },
    onBlur: () => {
      isEditing.current = false;
    },
  };

  return { value, setValue, focusProps };
}
