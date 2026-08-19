import { useEffect, useState } from "react";
import { useEditorMaybe } from "@grapesjs/react";

/**
 * The id of the canvas viewport currently selected, kept in sync with GrapesJS.
 *
 * `DeviceManager.getSelected()` is a Backbone model, so reading it in render
 * gives a value that never updates — every consumer needs the `device:select`
 * subscription, which is why it lives here rather than in the switcher.
 *
 * `useEditorMaybe`, not `useEditor` — `components/Canvas` is mounted outside the
 * `WithEditor` guard in `components/Layout`, so this runs at least once before
 * GrapesJS exists and the throwing variant would take the whole editor down.
 * That first render returns `""`, which every caller reads as "not the
 * responsive one" — the safe answer for both of them (the switcher highlights
 * nothing, the resizer stays hidden).
 */
export const useSelectedDevice = (): string => {
  const editor = useEditorMaybe();
  const [id, setId] = useState<string>(
    () => (editor?.Devices.getSelected()?.get("id") as string) ?? "",
  );

  useEffect(() => {
    if (!editor) return;

    const sync = () => setId((editor.Devices.getSelected()?.get("id") as string) ?? "");
    sync();
    editor.on("device:select", sync);
    return () => {
      editor.off("device:select", sync);
    };
  }, [editor]);

  return id;
};
