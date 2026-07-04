import { useCallback, useEffect, useState } from "react";
import { useEditor } from "@grapesjs/react";

export function useStyleDataBinding(propertyName: string) {
  const editor = useEditor();
  const selected = editor.getSelected();

  const [boundData, setBoundData] = useState<any>(null);
  const isDataBound = !!boundData;

  // 1. Sync state directly from the GrapesJS Rule Model
  const updateState = useCallback(() => {
    if (!selected) return;
    const rule = selected._getStyleRule();
    const bound =
      rule?.attributes?.__data_values?.style?.[propertyName] || null;
    setBoundData(bound);
  }, [selected, propertyName]);

  // 2. Listen for GrapesJS style updates
  useEffect(() => {
    updateState();
    editor.on(`component:styleUpdate:${propertyName}`, updateState);
    return () => {
      editor.off(`component:styleUpdate:${propertyName}`, updateState);
    };
  }, [updateState, editor]);

  // 3. Action to Set Binding
  const bindData = (dsId: string, recordId: string, propName: string) => {
    if (!selected) return;
    const dataVarPayload = {
      type: "data-variable",
      path: `${dsId}.${recordId}.${propName}`,
    };
    selected.addStyle({ [propertyName]: dataVarPayload });
    editor.trigger("component:styleUpdate", selected, {
      style: { [propertyName]: dataVarPayload },
    });
  };

  // 4. Action to Clear Binding
  const clearBinding = () => {
    if (!selected) return;
    const rule = selected._getStyleRule();
    if (rule?.attributes?.__data_values?.style) {
      delete rule.attributes.__data_values.style[propertyName];
    }
    editor.trigger("component:styleUpdate", selected, {
      style: { [propertyName]: "" },
    });
  };

  return {
    isDataBound,
    boundData,
    bindData,
    clearBinding,
  };
}
