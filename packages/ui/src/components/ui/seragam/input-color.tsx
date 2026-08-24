import { FC, useMemo } from "react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@repo/ui/components/ui/popover";
import {
  ColorPicker,
  ColorPickerAlpha,
  ColorPickerFormat,
  ColorPickerHue,
  ColorPickerOutput,
  ColorPickerPreview,
  ColorPickerProps,
  ColorPickerSelection,
} from "@repo/ui/components/ui/shadcn-io/color-picker";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "../input-group";

type InputColorProps = ColorPickerProps & {
  placeholder?: string;
  onChange?: (value: string) => void;
};

export const InputColor: FC<InputColorProps> = ({
  onChange,
  value,
  className,
  ...colorPickerProps
}) => {
  const v = useMemo(() => {
    return value?.toString();
  }, [value]);

  return (
    <ColorPicker onChange={onChange} defaultValue={value} {...colorPickerProps}>
      <Popover>
        {/*
          ⚠️ `className` styles the **input group**, not `ColorPicker`'s root.
          It used to ride along in the spread onto `ColorPicker`, whose root is a
          `flex size-full flex-col` wrapper — so a caller passing `h-8` sized the
          wrapper and the visible field stayed at the group's own `h-9`. The one
          caller that passed a height was silently getting none of it.
        */}
        <InputGroup className={className}>
          <InputGroupInput
            onChange={(e) => onChange?.(e.target.value)}
            value={v}
            placeholder={"none"}
          />
          <PopoverTrigger asChild={true}>
            <InputGroupAddon align="inline-end">
              <InputGroupButton>
                <ColorPickerPreview />
              </InputGroupButton>
            </InputGroupAddon>
          </PopoverTrigger>
        </InputGroup>
        <PopoverContent className="flex flex-col gap-2 p-2">
          <ColorPickerSelection className="h-20" />
          <div className="flex items-center gap-4">
            <ColorPickerPreview className="size-6" />
            <div className="grid grow gap-1">
              <ColorPickerHue />
              <ColorPickerAlpha />
            </div>
          </div>
        </PopoverContent>
      </Popover>
    </ColorPicker>
  );
};
