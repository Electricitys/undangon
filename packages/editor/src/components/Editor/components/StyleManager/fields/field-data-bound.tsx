import { Button } from "@repo/ui/components/ui/button";
import {
  InputGroup,
  InputGroupButton,
  InputGroupInput,
} from "@repo/ui/components/ui/input-group";
import { Link2Icon, XIcon } from "lucide-react";

interface FieldDataBoundProps {
  path: any; // The raw data object
  onClear: () => void;
}

export default function FieldDataBound({ path, onClear }: FieldDataBoundProps) {
  return (
    <InputGroup>
      <InputGroupInput value={path || "Bound to DataSource"} />
      <InputGroupButton onClick={onClear}>
        <XIcon size={14} />
      </InputGroupButton>
    </InputGroup>
  );
}
