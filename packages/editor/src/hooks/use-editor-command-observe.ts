import { useEditor } from "@grapesjs/react";
import { useEffect, useState } from "react";

export type CommandState = {
  id: string;
  isActive: boolean;
  run: (options?: any) => void;
  stop: (options?: any) => void;
  toggle: () => void;
};

export const useEditorCommandObserve = <T extends string>(
  cmdIds: T[],
): Record<T, CommandState> => {
  const editor = useEditor();
  const [, setUpdateCounter] = useState(0);
  const { Commands } = editor;

  const handleRun = (id: string, options?: any) => {
    Commands.run(id, options);
  };

  const handleStop = (id: string, options?: any) => {
    Commands.stop(id, options);
  };

  const handleToggle = (id: string) => {
    if (Commands.isActive(id)) {
      Commands.stop(id);
    } else {
      Commands.run(id);
    }
  };

  useEffect(() => {
    const cmdEvent = "command:run command:stop";
    const updateEvent = "update";

    const updateCounter = () => {
      setUpdateCounter((value) => value + 1);
    };

    const onCommand = ({ id }: any) => {
      if (cmdIds.includes(id as T)) {
        updateCounter();
      }
    };

    editor.on(cmdEvent, onCommand);
    editor.on(updateEvent, updateCounter);

    return () => {
      editor.off(cmdEvent, onCommand);
      editor.off(updateEvent, updateCounter);
    };
  }, [cmdIds, editor, setUpdateCounter]);

  // Construct and return the Record mapping each ID to its CommandState
  return cmdIds.reduce(
    (acc, id) => {
      acc[id] = {
        id,
        isActive: Commands.isActive(id),
        run: (options?: any) => handleRun(id, options),
        stop: (options?: any) => handleStop(id, options),
        toggle: () => handleToggle(id),
      };
      return acc;
    },
    {} as Record<T, CommandState>,
  );
};
