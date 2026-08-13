import { FC } from "react";
import { DataRecordFieldBaseType } from "./registry";

/**
 * A repeatable field, in the Data Sources record editor: shown, never edited.
 *
 * Every other renderer here is an input bound to a scalar. A repeater's value is
 * an array of rows, and there is no honest way to put that behind one input —
 * the registry's `TextField` fallback would render `[object Object]` and
 * overwrite the array with that string on the first keystroke, destroying the
 * customer's answers from a panel nobody opened to edit them.
 *
 * Rows are authored in two places that are built for it: the **Content Fields**
 * panel declares the columns, and the customer's **Content** tab fills them.
 * This is a read-only window onto the result.
 */
export const RepeaterField: FC<DataRecordFieldBaseType> = ({
  record,
  name,
  schema,
}) => {
  const value = record.get(name);
  const rows = Array.isArray(value) ? value.length : 0;
  const columns = Array.isArray(schema?.fields) ? schema.fields.length : 0;
  const itemLabel =
    typeof schema?.itemLabel === "string" && schema.itemLabel
      ? schema.itemLabel.toLowerCase()
      : "row";

  return (
    <div className="text-muted-foreground border-input rounded-md border border-dashed px-3 py-2 text-xs">
      <span className="text-foreground font-medium">
        {rows} {rows === 1 ? itemLabel : `${itemLabel}s`}
      </span>
      {columns > 0 && <> · {columns === 1 ? "1 column" : `${columns} columns`}</>}
      <p className="mt-1">
        Repeatable lists are edited from the Content Fields panel and filled in
        the invitation&apos;s Content tab.
      </p>
    </div>
  );
};
