import * as React from "react";
import { useEditor } from "@grapesjs/react";
import { useEffect, useState } from "react";
import {
  CodeXmlIcon,
  FullscreenIcon,
  InspectionPanelIcon,
  PencilRulerIcon,
  RedoIcon,
  SquareRoundCornerIcon,
  UndoIcon,
  VariableIcon,
} from "lucide-react";
import { cn } from "@repo/ui/lib/utils";
import { Button } from "@repo/ui/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@repo/ui/components/ui/tooltip";

interface CommandButton {
  id: string;
  icon: React.ElementType;
  label: string;
  options?: Record<string, any>;
  disabled?: () => boolean;
}

export default function TopbarButtons({
  className,
}: React.HTMLAttributes<HTMLDivElement>) {
  const editor = useEditor();
  const [, setUpdateCounter] = useState(0);
  const { UndoManager, Commands } = editor;

  const cmdButtons: CommandButton[] = React.useMemo(
    () => [
      {
        id: "var:open-variable-selector",
        label: "Compile",
        icon: VariableIcon,
      },
      {
        id: "core:data-source:compile",
        label: "Compile",
        icon: InspectionPanelIcon,
      },
      {
        id: "core:designer-mode",
        label: "Designer Mode",
        icon: PencilRulerIcon,
      },
      {
        id: "core:component-outline",
        label: "Show Outline",
        icon: SquareRoundCornerIcon,
      },
      {
        id: "core:fullscreen",
        label: "Fullscreen",
        icon: FullscreenIcon,
        options: { target: "#root" },
      },
      { id: "core:open-code", label: "Open Code", icon: CodeXmlIcon },
      {
        id: "core:undo",
        label: "Undo",
        icon: UndoIcon,
        disabled: () => !UndoManager.hasUndo(),
      },
      {
        id: "core:redo",
        label: "Redo",
        icon: RedoIcon,
        disabled: () => !UndoManager.hasRedo(),
      },
    ],
    [UndoManager]
  );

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

  return (
    <div className={cn("flex gap-2", className)}>
      {cmdButtons.map(({ id, icon: Icon, disabled, label, options = {} }) => (
        <Tooltip key={id}>
          <TooltipTrigger asChild>
            <Button
              type="button"
              size={"icon"}
              variant={Commands.isActive(id) ? "default" : "outline"}
              className={cn(disabled?.() && "opacity-50")}
              onClick={() =>
                Commands.isActive(id)
                  ? Commands.stop(id)
                  : Commands.run(id, options)
              }
              disabled={disabled?.()}
            >
              <Icon size={1} />
            </Button>
          </TooltipTrigger>
          <TooltipContent>{label}</TooltipContent>
        </Tooltip>
      ))}
    </div>
  );
}
