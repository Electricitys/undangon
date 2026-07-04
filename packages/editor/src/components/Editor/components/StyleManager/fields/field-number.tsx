import type { PropertyNumber } from "grapesjs";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@repo/ui/components/ui/input-group";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@repo/ui/components/ui/dropdown-menu";
import { BaseFieldProps } from "@repo/editor/types/base-field";

export default function FieldNumber({
  prop,
  localValue,
  valueWithDef,
  onChange,
}: BaseFieldProps<PropertyNumber>) {
  const units = prop.getUnits();
  const unit = prop.getUnit();

  return (
    <InputGroup>
      <InputGroupInput
        value={localValue}
        placeholder={valueWithDef}
        onChange={(e) => onChange(e.target.value)}
        className="h-8"
      />
      <InputGroupAddon align={"inline-end"}>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <InputGroupButton>{unit || "-"}</InputGroupButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            {units.map((u) => (
              <DropdownMenuItem key={u} onClick={() => prop.upUnit(u)}>
                {u}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </InputGroupAddon>
    </InputGroup>
  );
}
