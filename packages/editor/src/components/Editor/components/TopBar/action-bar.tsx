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
import { FC, PropsWithChildren } from "react";

export const ActionBar = () => {
  return (
    <div className="flex px-2 gap-2 items-center">
      <div>
        <ActionBarButton icon={UndoIcon} label="Undo" />
        <ActionBarButton icon={RedoIcon} label="Redo" />
      </div>
      <ActionBarButton icon={SquareDashedIcon} label="Outline" />
      <ActionBarButton icon={PlayIcon} label="Preview" />
      <ActionBarButton
        icon={BookCheckIcon}
        label={"Publish"}
        iconOnly={false}
        variant={"default"}
        size={"sm"}
      />
    </div>
  );
};

export const ActionBarButton: FC<{
  icon: LucideIcon;
  label: string;
  iconOnly?: boolean;
  variant?: ButtonProps["variant"];
  size?: ButtonProps["size"];
}> = ({
  label,
  icon: Icon,
  iconOnly = true,
  variant = "ghost",
  size = "icon-sm",
}) => {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant={variant} size={size}>
          {!iconOnly && label}
          <Icon />
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
};
