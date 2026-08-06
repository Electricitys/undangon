import {
  InputGroup,
  InputGroupButton,
  InputGroupInput,
} from "@repo/ui/components/ui/input-group";
import { XIcon } from "lucide-react";

interface FieldDataBoundProps {
  path: any; // The raw data object
  onClear: () => void;
}

export default function FieldDataBound({ path, onClear }: FieldDataBoundProps) {
  return (
    <InputGroup>
      {/* Read-only: the value is owned by the data record, and typing here would
          replace the resolver with a plain string, silently unbinding. */}
      <InputGroupInput
        value={path || "Bound to DataSource"}
        readOnly
        onChange={() => {}}
        title={path}
      />
      <InputGroupButton onClick={onClear} title="Remove binding">
        <XIcon size={14} />
      </InputGroupButton>
    </InputGroup>
  );
}
