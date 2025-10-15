import { FC, useState } from "react";
import { Option } from "./types";
import {
  Tags,
  TagsContent,
  TagsInput as UiTagsInput,
  TagsTrigger,
  TagsValue,
  TagsEmpty,
  TagsGroup,
  TagsItem,
} from "@repo/ui/components/ui/tags";
import { Button } from "@repo/ui/components/ui/button";
import { CheckIcon, PlusIcon } from "lucide-react";

type TagsInputProps = {
  values: string[];
  options: Option[];
  onCreate: (value: string) => void;
  onAdd: (value: string) => void;
  onRemove: (value: string) => void;
};

export const TagsInput: FC<TagsInputProps> = ({
  values = [],
  onCreate,
  onAdd,
  onRemove,
  options,
}) => {
  const [newTag, setNewTag] = useState("");
  const handleNewTag = () => {
    onCreate(newTag);
    setNewTag("");
  };
  return (
    <Tags>
      <TagsTrigger>
        {(values as string[]).map((value, idx) => {
          const option = options.find(({ value: v }) => v === value);
          return (
            <TagsValue key={`${idx}-${value}`} onRemove={() => onRemove(value)}>
              {option?.label}
            </TagsValue>
          );
        })}
      </TagsTrigger>
      <TagsContent>
        <UiTagsInput
          onValueChange={setNewTag}
          value={newTag}
          placeholder="Search tag..."
        />
        <TagsEmpty>
          <Button onClick={handleNewTag}>
            <PlusIcon />
            Create new tag {newTag}
          </Button>
        </TagsEmpty>
        <TagsGroup>
          {options.map(({ label, value }) => (
            <TagsItem key={`${value}`} value={value} onSelect={onAdd}>
              {label}
              {values.includes(value) && (
                <CheckIcon className="text-muted-foreground" size={14} />
              )}
            </TagsItem>
          ))}
        </TagsGroup>
      </TagsContent>
    </Tags>
  );
};
