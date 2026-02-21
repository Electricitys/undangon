import { Option } from "@/components/pages/panel/form-input/types";
import * as SelectPrimitive from "@radix-ui/react-select";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/components/ui/select";

export const SelectVisibility = ({
  id,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Root> & {
  id?: string;
}) => {
  const items: Option[] = [
    {
      label: "Public",
      value: "public",
    },
    {
      label: "Private",
      value: "private",
    },
    {
      label: "Unlisted",
      value: "unlisted",
    },
  ];

  return (
    <Select {...props}>
      <SelectTrigger id={id}>
        <SelectValue placeholder="Choose Visibility" />
      </SelectTrigger>
      <SelectContent>
        {items.map(({ label, value }) => (
          <SelectItem key={value} value={`${value}`}>
            {label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
};
