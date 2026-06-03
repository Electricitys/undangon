import { FC, useState } from "react";
import { DataRecord } from "grapesjs";
import {
  InputGroup,
  InputGroupButton,
  InputGroupInput,
} from "@repo/ui/components/ui/input-group";
import { ClipboardIcon, Settings2Icon, CheckIcon } from "lucide-react";
import { FieldRegistry } from "./fields/registry";
import { Button } from "@repo/ui/components/ui/button";

export const DataRecordField: FC<{ record: DataRecord }> = ({ record }) => {
  const [isEditing, setIsEditing] = useState(false);
  const type = record.get("type") || "text";
  const FieldComponent = FieldRegistry[type] || FieldRegistry.text;

  const handleCopyPath = () => {
    const path = record.getPaths("value");
    if (path[0]) navigator.clipboard.writeText(path[0]);
  };

  return (
    <div className="mb-3 p-2 border rounded-md bg-secondary/10 group">
      {/* Header Mode Toggle */}
      <div className="flex justify-between items-center mb-1">
        <span className="text-[10px] font-mono opacity-50 truncate max-w-37.5">
          {record.get("id")}
        </span>
        <Button
          variant="ghost"
          size="icon-xs"
          className={
            isEditing ? "text-primary" : "opacity-0 group-hover:opacity-100"
          }
          onClick={() => setIsEditing(!isEditing)}
        >
          {isEditing ? <CheckIcon size={12} /> : <Settings2Icon size={12} />}
        </Button>
      </div>

      {/* EDIT MODE: Metadata configuration */}
      {isEditing && (
        <div className="space-y-2 mb-3 border-b pb-3 border-dashed">
          <div className="flex gap-1">
            <InputGroupInput
              placeholder="ID"
              className="h-7 text-xs flex-2"
              defaultValue={record.get("id")}
              onBlur={(e) => record.set("id", e.target.value)}
            />
            <select
              className="h-7 text-[10px] bg-background border rounded px-1 flex-1 outline-none"
              defaultValue={type}
              onChange={(e) => record.set("type", e.target.value)}
            >
              {Object.keys(FieldRegistry).map((t) => (
                <option key={t} value={t}>
                  {t.toUpperCase()}
                </option>
              ))}
            </select>
          </div>

          <div className="flex gap-1">
            <InputGroupInput
              placeholder="Default Value"
              className="h-7 text-[10px] flex-1"
              defaultValue={record.get("defaultValue")}
              onBlur={(e) => record.set("defaultValue", e.target.value)}
            />
            <InputGroupInput
              placeholder="Placeholder"
              className="h-7 text-[10px] flex-1"
              defaultValue={record.get("placeholder")}
              onBlur={(e) => record.set("placeholder", e.target.value)}
            />
          </div>
        </div>
      )}

      {/* NORMAL MODE: The actual field value editor */}
      <InputGroup className="flex-nowrap h-8">
        {FieldComponent ? (
          <FieldComponent record={record} />
        ) : (
          "Unrecognized Type"
        )}
        <InputGroupButton onClick={handleCopyPath} title="Copy GrapesJS Path">
          <ClipboardIcon size={14} />
        </InputGroupButton>
      </InputGroup>
    </div>
  );
};
