import { useEditor } from "@grapesjs/react";
import { BaseFieldProps } from "@repo/editor/types/base-field";

export default function FieldFile({
  value,
  defValue,
  handleChange,
}: BaseFieldProps) {
  const editor = useEditor();

  const openAssets = () => {
    editor.Assets.open({
      select: (asset, complete) => {
        handleChange(asset.getSrc());
        if (complete) editor.Assets.close();
      },
      types: ["image"],
      accept: "image/*",
    });
  };

  return (
    <div className="flex flex-col items-center gap-3">
      {value && value !== defValue && (
        <div
          className="w-12.5 h-12.5 rounded inline-block bg-cover bg-center cursor-pointer"
          style={{ backgroundImage: `url("${value}")` }}
          onClick={() => handleChange("")}
        />
      )}
      <button type="button" onClick={openAssets}>
        Select Image
      </button>
    </div>
  );
}
