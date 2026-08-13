import { FC } from "react";
import { ValueControlProps } from "./controls";
import { DataRecordFieldBaseType } from "./registry";
import { useRecordField } from "./use-record-field";

/**
 * Binds a value-based control from `controls.tsx` to one field on a `DataRecord`.
 *
 * The single place record binding happens, so the debounce, the inbound-sync
 * suppression and the per-control storage options are all decided once instead of
 * being re-derived in ten renderers — which is how the two bugs in
 * {@link useRecordField}'s doc-block got in.
 *
 * `options` carries the quirks that are genuinely per-control: `empty` is the
 * value a missing field reads as (`""` for text, `false` for a switch), and
 * `debounceMs: 0` suits a control that emits one discrete change rather than a
 * stream of keystrokes.
 */
export const recordBound = <T,>(
  Control: FC<ValueControlProps<T>>,
  options?: { debounceMs?: number; empty?: T },
): FC<DataRecordFieldBaseType> => {
  const Bound: FC<DataRecordFieldBaseType> = ({ record, name, schema }) => {
    const { value, setValue, focusProps } = useRecordField<T>(
      record,
      name,
      options as never,
    );

    return (
      <Control
        value={value}
        onChange={setValue}
        schema={schema}
        {...focusProps}
      />
    );
  };

  // Keeps React DevTools and any future error boundary readable, rather than
  // showing ten anonymous `Bound` components.
  Bound.displayName = `recordBound(${Control.displayName || Control.name || "Control"})`;

  return Bound;
};
