import { FC } from "react";
import { ValueControlProps } from "./controls";
import { DataRecordFieldBaseType } from "./registry";
import { useRecordField, type RecordFieldOptions } from "./use-record-field";

/**
 * Binds a value-based control from `controls.tsx` to one field on a `DataRecord`.
 *
 * The single place record binding happens, so the write cadence, the inbound-sync
 * suppression and the per-control storage options are all decided once instead of
 * being re-derived in ten renderers — which is how the two bugs in
 * {@link useRecordField}'s doc-block got in.
 *
 * `options` carries the quirks that are genuinely per-control: `empty` is the
 * value a missing field reads as (`""` for text, `false` for a switch), and
 * `commitOn` says whether the control streams a value as it is typed or emits one
 * discrete, already-settled change. See the registry, which is where every
 * control's choice is made and argued.
 */
export const recordBound = <T,>(
  Control: FC<ValueControlProps<T>>,
  options?: RecordFieldOptions<T>,
): FC<DataRecordFieldBaseType> => {
  const Bound: FC<DataRecordFieldBaseType> = ({ record, name, schema }) => {
    const { value, setValue, focusProps } = useRecordField<T>(
      record,
      name,
      options,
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
