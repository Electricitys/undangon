import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@repo/ui/components/ui/form";
import { Input } from "@repo/ui/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@repo/ui/components/ui/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/components/ui/select";
import { Textarea } from "@repo/ui/components/ui/textarea";
import { ControllerProps, FieldPath, FieldValues } from "react-hook-form";
import {
  FormInputProps,
  RadioFormInput,
  SelectFormInput,
  TagsFormInput,
} from "./types";
import { TagsInput } from "./tags-input";
import { cn } from "@repo/ui/lib/utils";

export const FormInput = <
  TFieldValues extends FieldValues = FieldValues,
  TName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>,
>(
  props: FormInputProps<TFieldValues, TName, TFieldValues>
) => {
  const {
    control,
    label,
    helperText,
    description,
    name,
    className,
    type,
    ...rest
  } = props;
  let renderInput: ControllerProps["render"] = (props) => (
    <div {...props}>Please add type for FormInput {name}</div>
  );
  switch (type) {
    case "input": {
      renderInput = ({ field }) => <Input {...field} {...rest} />;
      break;
    }
    case "file": {
      renderInput = ({ field }) => <Input {...field} {...rest} type="file" />;
      break;
    }
    case "textarea": {
      renderInput = ({ field }) => <Textarea {...field} {...rest} />;
      break;
    }
    case "select": {
      const { options } = props as SelectFormInput;
      renderInput = ({ field }) => (
        <Select {...field}>
          <SelectTrigger>
            <SelectValue placeholder={rest.placeholder} />
          </SelectTrigger>
          <SelectContent>
            {options.map(({ label, value }) => (
              <SelectItem value={value}>{label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      );
      break;
    }
    case "radio": {
      const { options } = props as RadioFormInput;
      renderInput = ({ field }) => (
        <RadioGroup {...field}>
          {options.map(({ label, value }) => (
            <RadioGroupItem value={value}>{label}</RadioGroupItem>
          ))}
        </RadioGroup>
      );
      break;
    }
    case "tags": {
      const { options } = props as TagsFormInput;
      renderInput = ({ field }) => {
        const values = (field.value || []) as string[];
        const handleAdd = (value: string) => {
          if (values.indexOf(value) > -1) {
            handleRemove(value);
          } else {
            field.onChange([...values, value]);
          }
        };
        const handleRemove = (value: string) => {
          field.onChange([...values.filter((v) => v !== value)]);
        };
        const handleCreate = (value: string) => {
          field.onChange([...values, value]);
        };
        return (
          <TagsInput
            values={values}
            onAdd={handleAdd}
            onRemove={handleRemove}
            onCreate={handleCreate}
            options={options}
          />
        );
      };
      break;
    }
  }
  return (
    <FormField
      control={control}
      name={name}
      render={(prop) => {
        return (
          <FormItem className={cn("w-lg", className)}>
            <FormLabel>
              {label}
              {helperText && <FormDescription>{helperText}</FormDescription>}
            </FormLabel>
            <FormControl>{renderInput(prop as any)}</FormControl>
            <FormDescription>{description}</FormDescription>
            <FormMessage />
          </FormItem>
        );
      }}
    />
  );
};
