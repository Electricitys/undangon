import { Button, ButtonProps } from "@repo/ui/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@repo/ui/components/ui/tooltip";
import {
  LucideIcon,
  MagnetIcon,
  PlayIcon,
  RedoIcon,
  RocketIcon,
  SparklesIcon,
  SquareDashedIcon,
  StickyNoteXIcon,
  UndoIcon,
} from "lucide-react";
import { FC } from "react";
import { useEditor as useEditorInstance } from "@grapesjs/react";
import { useEditorCommandObserve } from "@repo/editor/hooks/use-editor-command-observe";
import { ANIM_PREVIEW_COMMAND } from "@repo/editor/plugins/Animation";
import { SNAP_PREVIEW_COMMAND } from "@repo/editor/plugins/ScrollSnap";
import { useEditor } from "../../provider";

export const ActionBar = () => {
  const { meta } = useEditor();
  const gjs = useEditorInstance();
  const { UndoManager } = gjs;
  const cmdState = useEditorCommandObserve([
    "core:undo",
    "core:redo",
    "core:component-outline",
    "core:preview",
    "core:publish",
    "core:save",
    ANIM_PREVIEW_COMMAND,
    SNAP_PREVIEW_COMMAND,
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
      {/* A separate command from `core:preview`, which `provider.tsx`
          repurposes to open an external preview tab. Selecting anything stops
          this one, so a designer cannot be stranded looking at a half-faded
          element they cannot click. */}
      <ActionBarButton
        icon={SparklesIcon}
        label="Play animations"
        variant={cmdState[ANIM_PREVIEW_COMMAND].isActive ? "outline" : "ghost"}
        onClick={() => cmdState[ANIM_PREVIEW_COMMAND].toggle()}
      />
      {/* Snap decks are dismantled on the canvas by default so every panel stays
          visible and droppable. This puts the real scroll port back. Unlike the
          animation toggle it survives a selection — clicking a panel while
          snapping is on is the point — and stops only on a drag. */}
      <ActionBarButton
        icon={MagnetIcon}
        label="Live snap"
        variant={cmdState[SNAP_PREVIEW_COMMAND].isActive ? "outline" : "ghost"}
        onClick={() => cmdState[SNAP_PREVIEW_COMMAND].toggle()}
      />
      <ActionBarButton
        icon={PlayIcon}
        label="Preview"
        variant={cmdState["core:preview"].isActive ? "outline" : "ghost"}
        onClick={() => cmdState["core:preview"].toggle()}
      />
      {meta.state === "production" ? (
        <ActionBarButton
          icon={StickyNoteXIcon}
          label={"Unpublish"}
          iconOnly={false}
          variant={"default"}
          size={"sm"}
          onClick={() =>
            cmdState["core:publish"].run({
              state: "draft",
            })
          }
        />
      ) : (
        <ActionBarButton
          icon={RocketIcon}
          label={"Publish"}
          iconOnly={false}
          variant={"default"}
          size={"sm"}
          onClick={() =>
            cmdState["core:publish"].run({
              state: "production",
            })
          }
        />
      )}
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
