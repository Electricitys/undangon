"use client";

import type {
  Property,
  PropertyComposite,
  PropertyNumber,
  PropertyRadio,
  PropertySelect,
  PropertySlider,
  PropertyStack,
} from "grapesjs";
import { Input } from "@repo/ui/components/ui/input";
import { Button } from "@repo/ui/components/ui/button";
import { PlusIcon, XIcon } from "lucide-react";
import { cn } from "@repo/ui/lib/utils";
import { HTMLProps, useEffect, useState } from "react";

// Components & Hooks
import { BreakpointIndicator } from "./breakpoint/breakpoint-indicator";
import DataBindingButton from "./data-bind-button"; // Adjust path
import { useStyleDataBinding } from "./data-bind-button/use-data-binding"; // Adjust path

// Input Sub-components
import FieldNumber from "./fields/field-number";
import FieldRadio from "./fields/field-radio";
import FieldSelect from "./fields/field-select";
import FieldSlider from "./fields/field-slider";
import FieldFile from "./fields/field-file";
import FieldComposite from "./fields/field-composite";
import FieldStack from "./fields/field-stack";
import FieldColor from "./fields/field-color";
import FieldFontPicker from "./fields/field-font-picker";

interface StylePropertyFieldProps extends HTMLProps<HTMLDivElement> {
  prop: Property;
  customField?: StylePropertyCustomField;
}

export type StylePropertyCustomField = {
  fontPicker: typeof FieldFontPicker;
};

export default function StylePropertyField({
  prop,
  ...rest
}: StylePropertyFieldProps) {
  const label = prop.getLabel();
  const type = prop.getType();
  const defValue = prop.getDefaultValue();
  const canClear = prop.canClear();
  const canRef = prop.attributes["canRef"];
  const propertyName = prop.getName();
  const propGetValue = () => prop.getValue({ noDefault: true });

  // 1. PLUG AND PLAY HOOK
  const { isDataBound, bindData, clearBinding } =
    useStyleDataBinding(propertyName);

  // 2. STANDARD VALUE STATE
  const [localValue, setLocalValue] = useState(propGetValue() || "");

  // Keep raw input text in sync with standard CSS changes
  useEffect(() => {
    setLocalValue(propGetValue() || "");
  }, [propGetValue()]);

  const handleChange = (val: string) => {
    setLocalValue(val);
    if (val === "") {
      prop.setValue("");
    } else {
      prop.upValue(val);
    }
  };

  const handleClear = () => {
    if (isDataBound) clearBinding();
    prop.clear(); // Wipes standard value
  };

  const sharedProps = {
    prop,
    value: localValue,
    localValue,
    defValue,
    valueWithDef: localValue || defValue,
    onChange: handleChange,
    handleChange,
  };

  const renderField = () => {
    // if (isDataBound) {
    //   return <FieldDataBound path={boundData.path} onClear={handleClear} />;
    // }
    // console.log(label, isVisible, prop);
    // if (!isVisible) return null;
    switch (propertyName) {
      case "font-family":
        return (
          <FieldFontPicker {...sharedProps} prop={prop as PropertySelect} />
        );
    }

    switch (type) {
      case "number":
        return <FieldNumber {...sharedProps} prop={prop as PropertyNumber} />;
      case "radio":
        return <FieldRadio {...sharedProps} prop={prop as PropertyRadio} />;
      case "select":
        return <FieldSelect {...sharedProps} prop={prop as PropertySelect} />;
      case "color":
        return <FieldColor {...sharedProps} prop={prop as Property} />;
      case "slider":
        return <FieldSlider {...sharedProps} prop={prop as PropertySlider} />;
      case "file":
        return <FieldFile {...sharedProps} />;
      case "composite":
        return (
          <FieldComposite {...sharedProps} prop={prop as PropertyComposite} />
        );
      case "stack":
        return <FieldStack {...sharedProps} prop={prop as PropertyStack} />;
      default:
        return (
          <Input
            value={localValue}
            placeholder={localValue || defValue}
            onChange={(e) => handleChange(e.target.value)}
            className="h-8"
          />
        );
    }
  };

  return (
    <div
      {...rest}
      className={cn("mb-3 px-2", prop.isFull() ? "w-full" : "w-1/2")}
    >
      <div
        className={cn(
          "flex mb-2 items-center",
          canClear && "font-semibold italic",
        )}
      >
        <div className="flex items-center gap-1 grow capitalize h-6">
          {label}
          {(canClear || isDataBound) && (
            <div className="cursor-pointer" onClick={handleClear}>
              <XIcon size={14} />
            </div>
          )}
        </div>

        {/* Says the value also exists on a breakpoint you are not looking at. */}
        <BreakpointIndicator prop={prop} />

        {/* 3. ISOLATED BUTTON COMPONENT */}
        {canRef && (
          <DataBindingButton isDataBound={isDataBound} onBind={bindData} />
        )}

        {type === "stack" && (
          <Button
            className="ml-2!"
            variant={"ghost"}
            size={"icon-xs"}
            onClick={() => (prop as any).addLayer({}, { at: 0 })}
          >
            <PlusIcon size={1} />
          </Button>
        )}
      </div>

      {renderField()}
    </div>
  );
}
