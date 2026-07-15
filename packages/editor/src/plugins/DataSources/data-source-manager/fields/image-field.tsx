import { FC, useEffect, useState } from "react";
import { DataRecord } from "grapesjs";
import { useEditorMaybe } from "@grapesjs/react";
import {
  InputGroupInput,
  InputGroupButton,
  InputGroup,
} from "@repo/ui/components/ui/input-group";
import { ImageIcon } from "lucide-react";
import { useDataSource } from "../provider";
import { DataRecordFieldBaseType } from "./registry";

export const ImageField: FC<DataRecordFieldBaseType> = ({ record }) => {
  const editor = useEditorMaybe();
  const { updateRecord } = useDataSource();
  const [internalValue, setInternalValue] = useState<string>(
    record.get("value") || "",
  );

  // Handle changes from parent (GrapesJS record)
  useEffect(() => {
    const handleRecordChange = () => {
      const recordValue = record.get("value") || "";
      if (recordValue !== internalValue) {
        setInternalValue(recordValue);
      }
    };

    record.on("change:value", handleRecordChange);
    return () => {
      record.off("change:value", handleRecordChange);
    };
  }, [record, internalValue]);

  // Debounced update to the record to prevent brute trigger updates
  useEffect(() => {
    const timeout = setTimeout(() => {
      const currentValue = record.get("value") || "";
      if (internalValue !== currentValue) {
        updateRecord(record, { value: internalValue });
      }
    }, 400); // 400ms debounce

    return () => clearTimeout(timeout);
  }, [internalValue, record, updateRecord]);

  const handleOpenAssets = () => {
    editor?.AssetManager.open({
      select(asset, complete) {
        setInternalValue(asset.getSrc());
        if (complete) editor.AssetManager.close();
      },
    });
  };

  return (
    <InputGroup>
      <InputGroupInput
        placeholder="Image URL"
        value={internalValue}
        onChange={(e) => setInternalValue(e.target.value)}
      />
      <InputGroupButton onClick={handleOpenAssets}>
        <ImageIcon size={14} />
      </InputGroupButton>
    </InputGroup>
  );
};
