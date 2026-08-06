import { FC } from "react";
import { useEditorMaybe } from "@grapesjs/react";
import {
  InputGroupInput,
  InputGroupButton,
  InputGroup,
} from "@repo/ui/components/ui/input-group";
import { ImageIcon } from "lucide-react";
import { DataRecordFieldBaseType } from "./registry";
import { useRecordField } from "./use-record-field";

export const ImageField: FC<DataRecordFieldBaseType> = ({ record, name }) => {
  const editor = useEditorMaybe();
  const { value, setValue, focusProps } = useRecordField<string>(record, name);

  const handleOpenAssets = () => {
    editor?.AssetManager.open({
      select(asset, complete) {
        setValue(asset.getSrc());
        if (complete) editor.AssetManager.close();
      },
    });
  };

  return (
    <InputGroup>
      <InputGroupInput
        placeholder="Image URL"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        {...focusProps}
      />
      <InputGroupButton onClick={handleOpenAssets} title="Choose from assets">
        <ImageIcon size={14} />
      </InputGroupButton>
    </InputGroup>
  );
};
