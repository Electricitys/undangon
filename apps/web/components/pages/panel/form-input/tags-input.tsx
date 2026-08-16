import { FC, KeyboardEvent, useMemo, useState } from "react";
import { Choices, Option } from "./types";
import {
  Tags,
  TagsContent,
  TagsInput as UiTagsInput,
  TagsTrigger,
  TagsValue,
  TagsEmpty,
  TagsGroup,
  TagsItem,
  TagsTriggerProps,
  TagsContentProps,
} from "@repo/ui/components/ui/tags";
import { Button } from "@repo/ui/components/ui/button";
import { CheckIcon, PlusIcon } from "lucide-react";
import { Options, type ResolvedOptions } from "./option-source";

type TagsInputProps = Choices & {
  values: string[];
  onChange?: (value: string[]) => void;

  placeholder?: string;

  triggerProps?: TagsTriggerProps;
  contentProps?: TagsContentProps;
};

export const TagsInput: FC<TagsInputProps> = ({
  values = [],
  onChange,
  placeholder,
  triggerProps,
  contentProps,
  ...choices
}) => (
  <Options {...choices} selected={values}>
    {({ options, loading }) => (
      <TagsBody
        values={values}
        options={options}
        loading={loading}
        onChange={onChange}
        placeholder={placeholder}
        triggerProps={triggerProps}
        contentProps={contentProps}
      />
    )}
  </Options>
);

const TagsBody: FC<
  Pick<ResolvedOptions, "options" | "loading"> &
    Omit<TagsInputProps, "options" | "source">
> = ({
  values = [],
  onChange,
  options,
  loading,
  placeholder,
  triggerProps,
  contentProps,
}) => {
  // Only tags the user typed in live here. The fetched list stays a prop, so
  // options arriving after mount actually show up — snapshotting them into state
  // is what used to leave an async list permanently empty.
  const [created, setCreated] = useState<Option[]>([]);
  const [newTag, setNewTag] = useState("");

  const allOptions = useMemo(() => {
    const known = new Set(options.map(({ value }) => String(value)));
    return [...options, ...created.filter((o) => !known.has(String(o.value)))];
  }, [options, created]);

  const handleAdd = (value: string) => {
    onChange?.(
      values.includes(value)
        ? values.filter((v) => v !== value)
        : [...values, value],
    );
  };

  const handleRemove = (value: string) => {
    onChange?.(values.filter((v) => v !== value));
  };

  const handleNewTag = () => {
    setCreated((s) => [...s, { label: newTag, value: newTag }]);
    handleAdd(newTag);
    setNewTag("");
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.code === "Enter" && newTag !== "") {
      if (!allOptions.find(({ value }) => value === newTag)) handleNewTag();
    }
  };

  return (
    <Tags>
      <TagsTrigger {...triggerProps}>
        {values.map((value, idx) => {
          const option = allOptions.find(({ value: v }) => String(v) === value);
          return (
            <TagsValue
              key={`${idx}-${value}`}
              onRemove={() => handleRemove(value)}
            >
              {/* Before the list lands there is no label to show, but the value
                  is still a real saved tag — render it rather than an empty chip. */}
              {option?.label ?? value}
            </TagsValue>
          );
        })}
      </TagsTrigger>
      <TagsContent {...contentProps}>
        <UiTagsInput
          onValueChange={setNewTag}
          onKeyDown={handleKeyDown}
          value={newTag}
          placeholder={placeholder}
        />
        <TagsEmpty>
          {loading ? (
            "Loading…"
          ) : newTag ? (
            <Button variant={"ghost"} onClick={handleNewTag}>
              <PlusIcon />
              Create new tag {newTag}
            </Button>
          ) : (
            "Type something..."
          )}
        </TagsEmpty>
        <TagsGroup>
          {allOptions.map(({ label, value }) => (
            <TagsItem key={`${value}`} value={`${value}`} onSelect={handleAdd}>
              {label}
              {values.includes(`${value}`) && (
                <CheckIcon className="text-muted-foreground" size={14} />
              )}
            </TagsItem>
          ))}
        </TagsGroup>
      </TagsContent>
    </Tags>
  );
};
