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
import { Textarea } from "@repo/ui/components/ui/textarea";
import { ControllerProps, FieldPath, FieldValues } from "react-hook-form";
import {
  AnyFormInput,
  Choices,
  FormInputProps,
  RepeaterFormInput,
} from "./types";
import { RepeaterInput } from "./repeater-input";
import { TagsInput } from "./tags-input";
import { SelectControl } from "./select-control";
import { Options } from "./option-source";
import { ImagePicker } from "./image-picker";
import { AssetPicker } from "./asset-picker";
import { Switch } from "@repo/ui/components/ui/switch";
import { InputColor } from "@repo/ui/components/ui/seragam/input-color";
import { cn } from "@repo/ui/lib/utils";
import { Skeleton } from "@repo/ui/components/ui/skeleton";

export const FormInput = <
  TFieldValues extends FieldValues = FieldValues,
  TName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>,
>(
  props: FormInputProps<TFieldValues, TName, TFieldValues>,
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
    // Pulled out of `rest` deliberately: `rest` is spread onto DOM-ish inputs,
    // and a `source` object reaching an `<input>` is a React warning at best.
    options,
    source,
    ...rest
  } = props as AnyFormInput<TFieldValues, TName, TFieldValues>;
  const choices = { options, source } as Choices;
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
      // An element, not inlined markup: `SelectControl` runs the options query
      // itself when handed a `source`, and a hook cannot live in this closure.
      renderInput = ({ field }) => (
        <SelectControl
          {...choices}
          value={field.value}
          onChange={(value) => field.onChange(value)}
          label={label}
          placeholder={rest.placeholder}
          disabled={rest.readOnly}
        />
      );
      break;
    }
    case "radio": {
      renderInput = ({ field }) => (
        <Options {...choices} selected={field.value}>
          {({ options: resolved }) => (
            <RadioGroup {...field}>
              {resolved.map(({ label, value }) => (
                <RadioGroupItem key={value} value={value as string}>
                  {label}
                </RadioGroupItem>
              ))}
            </RadioGroup>
          )}
        </Options>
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
      renderInput = ({ field }) => (
        <ImagePicker
          value={(field.value as string) || ""}
          options={options ?? []}
          onChange={(v) => field.onChange(v)}
          placeholder={rest.placeholder}
        />
      );
      break;
    }
    case "tags": {
      renderInput = ({ field, fieldState }) => {
        const values = (field.value || []) as string[];
        return (
          <TagsInput
            {...choices}
            values={values}
            onChange={(v) => {
              field.onChange(v);
            }}
            triggerProps={{
              "aria-invalid": fieldState.invalid,
            }}
            placeholder={rest.placeholder}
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
