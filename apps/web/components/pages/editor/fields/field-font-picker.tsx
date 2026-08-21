import { PropertySelect } from "grapesjs";
import { useEditor } from "@grapesjs/react";
import { useEffect, useState } from "react";
import { BaseFieldProps } from "@repo/editor/types/base-field";
import { FontSourceItemResponse } from "@/components/providers/font-source-provider";
import { FontPicker } from "@/components/seragam/font-picker";
import {
  FONTS_CHANGED_EVENT,
  usedFonts,
} from "@/components/pages/editor/plugins/font-picker/grapesjs-plugin";

/**
 * The Typography panel's font-family control.
 *
 * Owns the "which fonts does this template already use" read, because it is the
 * one place in the chain that holds the editor: the picker itself is a plain
 * combobox in `components/seragam` and must stay editor-agnostic (it is also
 * reachable from the trait panel). The registry is read from the font-manager
 * plugin rather than from `projectData.fontFamilies` — same list, but reading the
 * project data walks every component (ADR 0033).
 */
export const FieldFontPicker = ({
  onChange,
  value,
}: BaseFieldProps<PropertySelect>) => {
  const editor = useEditor();
  const [used, setUsed] = useState<FontSourceItemResponse[]>(() =>
    usedFonts(editor),
  );

  useEffect(() => {
    if (!editor) return;
    const sync = () => setUsed(usedFonts(editor));
    // Both edges: this field's own pick, and a project load restoring fonts
    // that were saved before this panel mounted.
    editor.on(FONTS_CHANGED_EVENT, sync);
    sync();
    return () => {
      editor.off(FONTS_CHANGED_EVENT, sync);
    };
  }, [editor]);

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

  return (
    <FontPicker
      value={value}
      usedFonts={used}
      onValueChange={handleChange as any}
    />
  );
};
