import { Button, ButtonProps } from "@repo/ui/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@repo/ui/components/ui/tooltip";
import {
  LucideIcon,
  MagnetIcon,
  MoveIcon,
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
import { FREE_POSITION_COMMAND } from "@repo/editor/plugins/FreePosition";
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
    FREE_POSITION_COMMAND,
  ]);

  /**
   * Designer mode is not in every editor.
   *
   * `PluginFreePosition` is added per resource in `editor-config.tsx` — templates
   * and blocks have it, invitations do not — so the command simply does not exist
   * in a customer's editor. Asking `Commands.has` is what keeps this bar from
   * needing to know anything about roles: the plugin set already decided, and a
   * button whose command is missing would be inert, which `plugins/Box` argues is
   * worse than no button.
   */
  const hasFreePosition = gjs.Commands.has(FREE_POSITION_COMMAND);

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
      {/* Free dragging for elements the designer has positioned. Like Live snap
          and unlike "Play animations", it survives a selection — selecting the
          thing you are about to move is the point. */}
      {hasFreePosition && (
        <ActionBarButton
          icon={MoveIcon}
          label="Designer mode"
          variant={
            cmdState[FREE_POSITION_COMMAND].isActive ? "outline" : "ghost"
          }
          onClick={() => cmdState[FREE_POSITION_COMMAND].toggle()}
        />
      )}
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
        {/*
          `aria-label` always, not only when the label is hidden.

          Most of these buttons are icon-only, so without it their accessible name
          is empty — a screen reader announces seven unlabelled buttons, and the
          tooltip is no help because it is not an accessible name. Setting it
          unconditionally is also what makes the bar addressable from a test:
          `getByRole("button", { name: "Designer mode" })` had nothing to match.

          Harmless when the text *is* rendered: an explicit `aria-label` simply
          wins over the same string as content.
        */}
        <Button
          variant={variant}
          size={size}
          disabled={disabled}
          aria-label={label}
          {...rest}
        >
          {!iconOnly && label}
          <Icon />
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
};
