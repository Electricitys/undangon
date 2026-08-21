import { useCallback, useEffect, useRef } from "react";

/**
 * How often each half of a bound write runs.
 *
 * `LIVE_WRITE_MS` is deliberately short — it is the canvas following your typing,
 * and after [ADR 0033] it is cheap. `COMMIT_IDLE_MS` is deliberately *long*: it is
 * the safety net for a value that arrives as a stream from something that never
 * blurs (dragging the hue slider in `ColorControl`, the asset dialog in
 * `ImageControl`, a repeater cell whose row is removed before it loses focus), and
 * it must never fire *between* two keystrokes. Inter-key intervals are well under
 * 300 ms even at 40 wpm, so 1200 ms only elapses when someone has genuinely
 * stopped.
 */
export const LIVE_WRITE_MS = 120;
export const COMMIT_IDLE_MS = 1200;

export type WriteCadenceOptions<T> = {
  /** The cheap write: paint the canvas, wake no panels. */
  onLive: (value: T) => void;
  /** The expensive, durable write. */
  onCommit: (value: T) => void;
  /**
   * `true` for a control that emits one already-settled value — a switch, a native
   * date picker. There is no stream to debounce and nothing to wait for, and
   * waiting would only make the control feel broken.
   */
  immediate?: boolean;
};

/**
 * The timing half of a two-channel write, shared by every bound input.
 *
 * Split out of `useRecordField` when the Content Fields *Sample* repeater needed
 * the same behaviour and could not use that hook: a cell lives at
 * `record.get('gallery')[i].caption`, which is an array element rather than a
 * record field. The alternative was a second copy of the timers — and a second
 * copy of this is precisely how `useRecordField`'s two original bugs got in, both
 * of them in duplicated debounce code.
 *
 * What it does **not** own is the value, or whether there is anything to write.
 * Each caller holds its own state, because they read it from different places (a
 * `DataRecord` field, an array element) and have to reconcile inbound changes
 * differently.
 *
 * ⚠️ **Deciding "nothing changed" by comparing against the stored value does not
 * work here, and the hook deliberately does not try.** A live write puts the value
 * on the record *without* committing it, so from then on the draft and the store
 * agree while the durable write is still owed. An earlier version of this deduped
 * against the store and silently dropped every schema write — the canvas looked
 * right and nothing persisted. Callers track dirtiness against the last value they
 * **committed**, which is the same trap [ADR 0031] hit from the other direction.
 *
 * ⚠️ `onLive` / `onCommit` are read through a ref, so a caller may pass a fresh
 * closure every render without restarting an in-flight gesture. Passing them as
 * effect dependencies instead would cancel and re-arm both timers on every
 * keystroke, which silently turns the idle commit into a timer that can never
 * elapse.
 */
export function useWriteCadence<T>({
  onLive,
  onCommit,
  immediate = false,
}: WriteCadenceOptions<T>) {
  const live = useRef<ReturnType<typeof setTimeout> | null>(null);
  const idle = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handlers = useRef({ onLive, onCommit });
  handlers.current = { onLive, onCommit };

  const cancel = useCallback(() => {
    if (live.current) clearTimeout(live.current);
    if (idle.current) clearTimeout(idle.current);
    live.current = null;
    idle.current = null;
  }, []);

  // A component that unmounts mid-gesture — a repeater row being deleted, the
  // panel being switched — must not fire a write into a record that has moved on.
  useEffect(() => cancel, [cancel]);

  /**
   * Flush now, cancelling both timers.
   *
   * Unconditional on purpose — the caller must not call this unless it owes a
   * write. Blur after an idle commit would otherwise repeat the whole expensive
   * write for an identical value, landing exactly on the designer's click, which
   * is the one freeze they would actually notice.
   */
  const commit = useCallback(
    (value: T) => {
      cancel();
      handlers.current.onCommit(value);
    },
    [cancel],
  );

  const schedule = useCallback(
    (value: T) => {
      cancel();

      if (immediate) {
        handlers.current.onCommit(value);
        return;
      }

      live.current = setTimeout(() => {
        handlers.current.onLive(value);
      }, LIVE_WRITE_MS);

      idle.current = setTimeout(() => {
        handlers.current.onCommit(value);
      }, COMMIT_IDLE_MS);
    },
    [cancel, immediate],
  );

  return { schedule, commit, cancel };
}
