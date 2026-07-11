import { Button, ButtonProps } from "@repo/ui/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@repo/ui/components/ui/tooltip";
import {
  BookCheckIcon,
  LucideIcon,
  PlayIcon,
  RedoIcon,
  SquareDashedIcon,
  UndoIcon,
} from "lucide-react";
import { FC } from "react";
import { useEditor } from "@grapesjs/react";
import { useEditorCommandObserve } from "@repo/editor/hooks/use-editor-command-observe";

export const ActionBar = () => {
  const { UndoManager } = useEditor();
  const cmdState = useEditorCommandObserve([
    "core:undo",
    "core:redo",
    "core:component-outline",
    "core:preview",
    "core:publish",
    "core:save",
  ]);
  return (
    <div className="flex px-2 gap-2 items-center">
      <div>
        <ActionBarButton
          icon={UndoIcon}
          label="Undo"
          disabled={!UndoManager.hasUndo()}
          onClick={() => cmdState["core:undo"].toggle()}
        />
        <ActionBarButton
          icon={RedoIcon}
          label="Redo"
          disabled={!UndoManager.hasRedo()}
          onClick={() => cmdState["core:redo"].toggle()}
        />
      </div>
      <ActionBarButton
        icon={SquareDashedIcon}
        label="Outline"
        variant={
          cmdState["core:component-outline"].isActive ? "outline" : "ghost"
        }
        onClick={() => cmdState["core:component-outline"].toggle()}
      />
      <ActionBarButton
        icon={PlayIcon}
        label="Preview"
        variant={cmdState["core:preview"].isActive ? "outline" : "ghost"}
        onClick={() => cmdState["core:preview"].toggle()}
      />
      <ActionBarButton
        icon={BookCheckIcon}
        label={"Publish"}
        iconOnly={false}
        variant={"default"}
        size={"sm"}
        onClick={() => cmdState["core:publish"].toggle()}
      />
    </div>
  );
};

export const ActionBarButton: FC<{
  icon: LucideIcon;
  label: string;
  iconOnly?: boolean;
  disabled?: boolean;
  variant?: ButtonProps["variant"];
  size?: ButtonProps["size"];
  onClick?: ButtonProps["onClick"];
}> = ({
  label,
  icon: Icon,
  iconOnly = true,
  disabled = false,
  variant = "ghost",
  size = "icon-sm",

  ...rest
}) => {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant={variant} size={size} disabled={disabled} {...rest}>
          {!iconOnly && label}
          <Icon />
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
};
