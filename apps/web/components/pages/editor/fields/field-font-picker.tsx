import { PropertySelect } from "grapesjs";
import { useEditor } from "@grapesjs/react";
import { BaseFieldProps } from "@repo/editor/types/base-field";
import { FontSourceItemResponse } from "@/components/providers/font-source-provider";
import { FontPicker } from "@/components/seragam/font-picker";

export const FieldFontPicker = ({
  onChange,
  value,
}: BaseFieldProps<PropertySelect>) => {
  const editor = useEditor();
  const handleChange = (value: string, font: FontSourceItemResponse) => {
    onChange(value);
    editor.trigger("font:selected", {
      id: font.id,
      family: font.family,
      subsets: font.subsets,
      weights: font.weights,
      styles: font.styles,
      defSubset: font.defSubset,
      variable: font.variable,
      category: font.category,
    });
  };
  return <FontPicker value={value} onValueChange={handleChange as any} />;
};
