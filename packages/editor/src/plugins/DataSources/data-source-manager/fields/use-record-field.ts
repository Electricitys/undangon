import { useCallback, useEffect, useRef, useState } from "react";
import { useEditorMaybe } from "@grapesjs/react";
import type { DataRecord } from "grapesjs";
import { useRecordWriter } from "../../../../data-sources/record-writer";
import { useWriteCadence } from "./use-write-cadence";

export type RecordFieldOptions<T> = {
  /** What a missing field reads as: `""` for text, `false` for a switch. */
  empty?: T;
  /**
   * `"blur"` — a typed value: the canvas follows on a short live write, and the
   * durable one waits for blur, Enter, or a long idle.
   *
   * `"change"` — one discrete event (a switch, a native date picker): there is
   * nothing to stream and nothing to wait for, so both halves run at once.
   */
  commitOn?: "blur" | "change";
};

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
 * ## Two channels, not one debounce
 *
 * This used to be a single 400 ms debounce that did everything, and the
 * *everything* was the problem. In Content Fields **Sample** mode a write also
 * persists the value as the field's `default`, which is a whole-schema `set` plus a
 * `data` event that every panel listens to — and one of those listeners is mounted
 * once per rendered trait field. Slowing the debounce down only made the freezes
 * rarer and longer, and moved them onto the designer's click.
 *
 * So the write is split by *what the designer is watching*:
 *
 * | | fires | does |
 * |---|---|---|
 * | **live** | shortly after a keystroke | `record.set` only — the canvas follows, because GrapesJS' `DataResolverListener` watches the *record's* own `change` event |
 * | **commit** | blur, Enter, or a long idle | the panel-wide `data` event, and whatever the writer considers durable |
 *
 * A `"change"` control collapses the two, because a switch has no in-between state
 * to stream. See [ADR 0033]; the timers live in {@link useWriteCadence}.
 *
 * Inbound updates are ignored while the input is focused, and while a write is
 * still in flight, so the user's typing is never yanked out from under them.
 */
export function useRecordField<T = string>(
  record: DataRecord,
  name: string,
  { empty = "" as unknown as T, commitOn = "blur" }: RecordFieldOptions<T> = {},
) {
  const editor = useEditorMaybe();
  // Defaults to writing straight onto the record; the Content Fields Sample panel
  // swaps it for one that also persists the value as the field's default.
  const write = useRecordWriter();

  const read = useCallback((): T => {
    const value = record.get(name);
    return (value === undefined || value === null ? empty : value) as T;
  }, [record, name, empty]);

  const [value, setValue] = useState<T>(read);
  const isEditing = useRef(false);
  /**
   * The last value **committed**, and dirtiness measured against it.
   *
   * ⚠️ Not against `read()`. A live write lands the value on the record without
   * committing it, so from that moment the record and the draft agree while the
   * durable write is still owed — comparing against the record concludes "nothing
   * to do" and the schema `default` is never written. The canvas looks right and
   * nothing persists, which is the worst shape a bug can have here.
   *
   * Refs rather than state because the inbound listener is registered once per
   * field and would otherwise close over a stale `value`.
   */
  const committed = useRef<T>(read());
  /**
   * The last value **written to the record**, by either channel.
   *
   * ⚠️ Tracked separately from `committed`, and both are needed. Measuring
   * dirtiness against `committed` alone loses an edit; measuring it against the
   * record alone loses the durable write. The two failures are mirror images:
   *
   * | | |
   * |---|---|
   * | against `committed` only | a live write lands `"Rina "`; backspace brings the draft back to `"Rina"`, which *equals* `committed`, so the effect concludes there is nothing to do and cancels. The record keeps `"Rina "` forever and blur commits nothing — input, record and stored default all disagree. |
   * | against the record only | a live write makes them agree while the schema `default` is still owed, so blur skips the commit. Canvas right, nothing persisted. |
   *
   * So a field is dirty when **either** the record needs updating *or* the durable
   * write is owed.
   */
  const written = useRef<T>(read());
  const dirty = useRef(false);

  const { schedule, commit, cancel } = useWriteCadence<T>({
    immediate: commitOn === "change",
    onLive: (next) => {
      written.current = next;
      write(record, { [name]: next }, { commit: false });
    },
    onCommit: (next) => {
      committed.current = next;
      written.current = next;
      dirty.current = false;
      write(record, { [name]: next }, { commit: true });
    },
  });

  // Pull external changes in. `data:path:<source>.<record>.<field>` is the real
  // per-field event; the record's own `change` covers a wholesale replace.
  useEffect(() => {
    /**
     * Re-keying to another field abandons the previous one's gesture rather than
     * writing its value into this one. That was the second of this hook's two
     * original bugs — a renderer reused across a repeater's columns wrote to the
     * wrong field — and the two-channel split reopens the door, because a value
     * can now be owed a write for over a second after the last keystroke.
     */
    cancel();
    dirty.current = false;
    committed.current = read();
    written.current = read();
    setValue(read());

    const sync = () => {
      // Never while the designer is typing, and never while a write is owed: both
      // would replace the draft with a value they are in the middle of changing.
      if (isEditing.current || dirty.current) return;
      const next = read();
      committed.current = next;
      written.current = next;
      setValue(next);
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

    return () => {
      record.off("change", sync);
      if (editor && path) editor.off(path, sync);
    };
  }, [editor, record, name, read, cancel]);

  // Push local edits out. Dirty if the record is behind **or** the durable write
  // is still owed — see the note on `written`.
  useEffect(() => {
    if (value === committed.current && value === written.current) {
      dirty.current = false;
      cancel();
      return;
    }
    dirty.current = true;
    schedule(value);
  }, [value, schedule, cancel]);

  /**
   * Spread onto the input. Suppresses inbound sync while the designer types, and
   * turns leaving the field into the commit.
   *
   * Blur flushes rather than waiting out the idle timer, and that is a correctness
   * rule rather than a nicety: blur is usually caused by a click on something that
   * acts on this value immediately — "Add row" in the repeater editor is the sharp
   * case, because it re-reads the array from the record, so a still-pending
   * keystroke would be silently discarded and the cell would visibly revert.
   *
   * Escape is deliberately **not** a revert, unlike a style field's. By the time
   * you press it the value is already on the canvas, so reverting would undo a
   * visible change with no visible cause. Undo is the way back.
   */
  const flush = useCallback(() => {
    // Guarded, because `commit` is unconditional by design: blurring a field you
    // did not touch must not trigger a whole-schema write.
    if (dirty.current) commit(value);
  }, [commit, value]);

  const focusProps = {
    onFocus: () => {
      isEditing.current = true;
    },
    onBlur: () => {
      isEditing.current = false;
      flush();
    },
    onKeyDown: (event: { key: string }) => {
      // Commit without leaving the field: a designer filling in a form expects it,
      // and it makes the value durable before they reach for Save.
      if (event.key === "Enter") flush();
    },
  };

  return { value, setValue, focusProps, commit: flush };
}
