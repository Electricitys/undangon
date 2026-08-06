import { FC } from "react";
import { fieldRendererFor } from "./fields/registry";
import { useDataSource } from "./provider";

export const DataRecordField: FC<{
  recordId: string;
  sourceId: string;
  /** The field's full schema entry — carries the control, placeholder, options. */
  schema?: Record<string, unknown>;
  name: string;
}> = ({ recordId, sourceId, schema, name: field }) => {
  const { getRecord } = useDataSource();
  const record = getRecord(sourceId, recordId);

  if (!record) {
    return (
      <div className="text-muted-foreground text-xs">Record not found.</div>
    );
  }

  const FieldComponent = fieldRendererFor(schema);
  return <FieldComponent name={field} record={record} schema={schema} />;
};
