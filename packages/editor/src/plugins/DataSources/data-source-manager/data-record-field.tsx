import { FC } from "react";
import { FieldRegistry } from "./fields/registry";
import { useDataSource } from "./provider";

export const DataRecordField: FC<{
  recordId: string;
  sourceId: string;
  type: string;
  name: string;
}> = ({ recordId, sourceId, type, name: field }) => {
  const { getRecord } = useDataSource();
  const record = getRecord(sourceId, recordId);
  const FieldComponent = FieldRegistry[type] || FieldRegistry.text;
  if (!FieldComponent || !record) {
    return "Unrecognize type.";
  }
  return <FieldComponent name={field} record={record} />;
};
