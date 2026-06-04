import { FC, useEffect, useState } from "react";
import { DataRecord } from "grapesjs";
import { Input } from "@repo/ui/components/ui/input";
import { useDataSource } from "../provider";

export const TextField: FC<{ record: DataRecord }> = ({ record }) => {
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

  return (
    <Input
      placeholder={record.get("placeholder") || "Enter value..."}
      value={internalValue}
      onChange={(e) => setInternalValue(e.target.value)}
    />
  );
};
