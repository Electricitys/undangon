import { FC } from "react";
import { DataRecord } from "grapesjs";
import { useEditorMaybe } from "@grapesjs/react";
import {
  InputGroupInput,
  InputGroupButton,
} from "@repo/ui/components/ui/input-group";
import { ImageIcon } from "lucide-react";

export const ImageField: FC<{ record: DataRecord }> = ({ record }) => {
  const editor = useEditorMaybe();

  const handleOpenAssets = () => {
    editor?.AssetManager.open({
      select(asset, complete) {
        record.set("value", asset.getSrc());
        if (complete) editor.AssetManager.close();
      },
    });
  };

  return (
    <>
      <InputGroupInput
        placeholder="Image URL"
        defaultValue={record.get("value")}
        onBlur={(e) => record.set("value", e.target.value)}
      />
      <InputGroupButton onClick={handleOpenAssets}>
        <ImageIcon size={14} />
      </InputGroupButton>
    </>
  );
};
