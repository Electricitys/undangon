import { FC, useState } from "react";
import { DataRecord } from "grapesjs";
import {
  InputGroup,
  InputGroupButton,
  InputGroupInput,
} from "@repo/ui/components/ui/input-group";
import {
  ClipboardIcon,
  Settings2Icon,
  CheckIcon,
  Trash2Icon,
} from "lucide-react";
import { FieldRegistry } from "./fields/registry";
import { Button } from "@repo/ui/components/ui/button";
import { useDataSource } from "./provider";

export const DataRecordField: FC<{
  recordId: string;
  sourceId: string;
  type: string;
  name: string;
}> = ({ recordId, sourceId, type, name: field }) => {
  const { getRecord } = useDataSource();
  const [isEditing, setIsEditing] = useState(false);
  const record = getRecord(sourceId, recordId);
  const FieldComponent = FieldRegistry[type] || FieldRegistry.text;
  const handleCopyPath = () => {
    // Generate path manually to avoid Backbone "cl is undefined" errors
    const recordId = record?.get("id");
    const path = `${sourceId}.${recordId}.value`;
    navigator.clipboard.writeText(path);
  };
  if (!FieldComponent || !record) {
    return "Unrecognize type.";
  }
  return <FieldComponent name={field} record={record} />;
};
