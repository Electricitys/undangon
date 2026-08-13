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
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/components/ui/select";
import { Textarea } from "@repo/ui/components/ui/textarea";
import { ControllerProps, FieldPath, FieldValues } from "react-hook-form";
import {
  FormInputProps,
  ImageFormInput,
  RadioFormInput,
  RepeaterFormInput,
  SelectFormInput,
  TagsFormInput,
} from "./types";
import { RepeaterInput } from "./repeater-input";
import { TagsInput } from "./tags-input";
import { ImagePicker } from "./image-picker";
import { AssetPicker } from "./asset-picker";
import { Switch } from "@repo/ui/components/ui/switch";
import { InputColor } from "@repo/ui/components/ui/seragam/input-color";
import { cn } from "@repo/ui/lib/utils";
import { Skeleton } from "@repo/ui/components/ui/skeleton";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@repo/ui/components/ui/empty";

export const FormInput = <
  TFieldValues extends FieldValues = FieldValues,
  TName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>,
>(
  props: FormInputProps<TFieldValues, TName, TFieldValues>
) => {
  // Before the destructure and the switch, because a repeater is not one
  // controlled input: it owns an array and renders a whole sub-form per row.
  // Routing it through the shared `FormField`/`FormControl` wrapper below would
  // register the array itself as a single field and hand the row inputs a
  // `field.value` that is an array.
  if (props.type === "repeater") {
    return (
      <RepeaterInput
        {...(props as RepeaterFormInput<TFieldValues, TName, TFieldValues>)}
      />
    );
  }

  const {
    control,
    label,
    helperText,
    description,
    name,
    className,
    type,
    loading,
    required,
    disabled: _disabled,
    ...rest
  } = props;
  let renderInput: ControllerProps["render"] = (props) => (
    <div {...props}>Please add type for FormInput {name}</div>
  );
  switch (type) {
    case "input": {
      renderInput = ({ field }) => {
        return <Input {...field} value={field.value || ""} {...rest} />;
      };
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
        // `value` is required: without it the trigger never reflects
        // `form.reset(...)`, so every edit form silently showed an empty
        // dropdown over a real stored value.
        <Select
          value={field.value ? String(field.value) : ""}
          onValueChange={(value) => field.onChange(value)}
        >
          <SelectTrigger className="w-full">
            <SelectValue placeholder={rest.placeholder} />
          </SelectTrigger>
          <SelectContent>
            {options.length > 0 ? (
              <SelectGroup>
                <SelectLabel>{label}</SelectLabel>
                {options.map(({ label, value }) => (
                  <SelectItem key={value} value={value as string}>
                    {label}
                  </SelectItem>
                ))}
              </SelectGroup>
            ) : (
              <SelectGroup>
                <Empty>
                  <EmptyHeader>
                    <EmptyTitle>Empty</EmptyTitle>
                    <EmptyDescription>No data found</EmptyDescription>
                  </EmptyHeader>
                </Empty>
              </SelectGroup>
            )}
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
            <RadioGroupItem value={value as string}>{label}</RadioGroupItem>
          ))}
        </RadioGroup>
      );
      break;
    }
    case "number": {
      renderInput = ({ field }) => (
        <Input
          {...field}
          type="number"
          value={field.value ?? ""}
          onChange={(e) =>
            field.onChange(e.target.value === "" ? "" : Number(e.target.value))
          }
          {...rest}
        />
      );
      break;
    }
    case "date":
    case "datetime": {
      renderInput = ({ field }) => (
        <Input
          {...field}
          type={type === "date" ? "date" : "datetime-local"}
          value={(field.value as string) || ""}
          {...rest}
        />
      );
      break;
    }
    case "color": {
      renderInput = ({ field }) => (
        <InputColor
          value={(field.value as string) || ""}
          onChange={(value) => field.onChange(value)}
          placeholder={rest.placeholder}
        />
      );
      break;
    }
    case "switch": {
      renderInput = ({ field }) => (
        <div className="flex h-9 items-center">
          <Switch
            checked={!!field.value}
            onCheckedChange={(v) => field.onChange(v)}
            disabled={rest.readOnly}
          />
        </div>
      );
      break;
    }
    case "asset": {
      renderInput = ({ field }) => (
        <AssetPicker
          value={(field.value as string) || ""}
          onChange={(v) => field.onChange(v)}
          placeholder={rest.placeholder}
          disabled={rest.readOnly}
        />
      );
      break;
    }
    case "image": {
      const { options } = props as ImageFormInput;
      renderInput = ({ field }) => (
        <ImagePicker
          value={(field.value as string) || ""}
          options={options}
          onChange={(v) => field.onChange(v)}
          placeholder={rest.placeholder}
        />
      );
      break;
    }
    case "tags": {
      const { options } = props as TagsFormInput;
      renderInput = ({ field, fieldState }) => {
        const values = (field.value || []) as string[];
        return (
          <TagsInput
            values={values}
            options={options}
            onChange={(v) => {
              field.onChange(v);
            }}
            triggerProps={{
              "aria-invalid": fieldState.invalid,
            }}
            {...rest}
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
              {required && (
                <span aria-hidden className="text-destructive">
                  *
                </span>
              )}
              {helperText && <FormDescription>{helperText}</FormDescription>}
            </FormLabel>
            <FormControl>
              {loading ? (
                <Skeleton className="h-11 w-full" />
              ) : (
                renderInput(prop as any)
              )}
            </FormControl>
            {description && <FormDescription>{description}</FormDescription>}
            <FormMessage />
          </FormItem>
        );
      }}
    />
  );
};
