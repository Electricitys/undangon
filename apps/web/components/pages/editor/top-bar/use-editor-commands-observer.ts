import { useEditor } from "@grapesjs/react";
import { useEffect, useState } from "react";
import { CommandButton } from "./top-bar-buttons";
import { run } from "node:test";

export const useEditorCommandsObservers = ({
  cmdButtons,
}: {
  cmdButtons: CommandButton[];
}) => {
  const editor = useEditor();
  const [, setUpdateCounter] = useState(0);
  const { Commands } = editor;

  useEffect(() => {
    const cmdEvent = "command:run command:stop";
    const updateEvent = "update";
    const updateCounter = () => {
      setUpdateCounter((value) => value + 1);
    };
    const onCommand = ({ id }: any) => {
      cmdButtons.find((btn) => btn.id === id) && updateCounter();
    };
    editor.on(cmdEvent, onCommand);
    editor.on(updateEvent, updateCounter);

    return () => {
      editor.off(cmdEvent, onCommand);
      editor.off(updateEvent, updateCounter);
    };
  }, [cmdButtons, editor, setUpdateCounter]);
};
