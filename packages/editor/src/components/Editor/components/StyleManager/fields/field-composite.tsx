import { type PropertyComposite } from "grapesjs";
import StylePropertyField from "../style-property-field"; // Adjust import path
import { BaseFieldProps } from "@repo/editor/types/base-field";
import { Input } from "@repo/ui/components/ui/input";
import { useEditor } from "@grapesjs/react";
import { useEffect, useState, useRef } from "react";
import { useDebouncedValue } from "@repo/editor/hooks/use-debounced-value";
import { ButtonGroup } from "@repo/ui/components/ui/button-group";
import { Button } from "@repo/ui/components/ui/button";
import { SquareDashedBottomIcon, SquareIcon } from "lucide-react";
import { useDisclosure } from "@repo/editor/hooks/use-disclosure";
import { joinComposite } from "../value-input";
import { FIELD_H } from "../field-kind";

export default function FieldComposite({
  prop,
}: BaseFieldProps<PropertyComposite>) {
  const editor = useEditor();
  const selected = editor.getSelected();
  const propertyName = prop.getName();
  const properties = prop.getProperties();
  const defValue = prop.getDefaultValue();
  const rawValue = prop.getValue();

  // --- THE LOCKS ---
  // We use refs to track state outside the React render cycle to break infinite loops.
  const initialPropValue = prop.getValue() as string;
  const lastKnownValue = useRef<string>(initialPropValue ?? rawValue);
  const isSyncingOut = useRef(false);

  const [localValue, setLocalValue] = useState(lastKnownValue.current);
  const valueWithDef = rawValue || defValue;
  const [isOpen, { open, close }] = useDisclosure();
  const [debouncedValue] = useDebouncedValue(localValue, 300);

  // 1. Sync OUT to GrapesJS
  useEffect(() => {
    if (!editor || !selected) return;

    // Break the loop: If the debounced value is exactly what we already know GrapesJS has, do nothing.
    if (debouncedValue === lastKnownValue.current) return;

    // Lock the listener. Backbone events fire synchronously, so we wrap the execution in a flag.
    isSyncingOut.current = true;
    lastKnownValue.current = debouncedValue;

    const style = { [propertyName]: debouncedValue };
    selected.addStyle(style);
    editor.trigger(`component:styleUpdate:${propertyName}`, selected, {
      style: style,
    });

    // Unlock immediately after execution
    isSyncingOut.current = false;
  }, [editor, debouncedValue, selected, propertyName]);

  // 2. Sync IN from GrapesJS (External changes)
  useEffect(() => {
    const updateState = () => {
      // Break the loop: If we are the ones actively pushing this change to GrapesJS, ignore the echo event.
      if (isSyncingOut.current) return;

      /**
       * ⚠️ Join only the parts that have something in them.
       *
       * `getValues` stringifies every child (`"" + prop.__getFullValue()`), so a
       * fully cleared `margin` joined to `"   "` — three spaces, which is
       * **truthy**, so the sync-out below wrote `margin: "   "` into the rule and
       * `setStyle` kept it, because it only deletes a value that is exactly `''`.
       *
       * The `?? prop.getValue(...)` that used to follow was dead: `Array.join`
       * never returns nullish.
       */
      const currentValues = prop.getValues({ byName: true });
      const latestValue = joinComposite(Object.values(currentValues));
      // Break the loop: Ensure the value actually changed before updating React state.
      if (latestValue !== lastKnownValue.current) {
        lastKnownValue.current = latestValue;
        setLocalValue(latestValue);
      }
    };

    editor.on(`component:styleUpdate:${propertyName}`, updateState);
    prop.on("change:value", updateState);

    return () => {
      editor.off(`component:styleUpdate:${propertyName}`, updateState);
      prop.off("change:value", updateState);
    };
  }, [editor, propertyName, prop]);

  return (
    <>
      <div className="grid grid-cols-2 gap-2 mb-2">
        <Input
          className={FIELD_H}
          readOnly={isOpen}
          value={isOpen ? "" : localValue}
          placeholder={isOpen ? "custom" : valueWithDef}
          onChange={(e) => setLocalValue(e.target.value)}
        />
        <ButtonGroup className="w-full">
          <Button
            size={"icon-sm"}
            onClick={close}
            variant={isOpen ? "outline" : "default"}
          >
            <SquareIcon />
          </Button>
          <Button
            size={"icon-sm"}
            onClick={open}
            variant={isOpen ? "default" : "outline"}
          >
            <SquareDashedBottomIcon />
          </Button>
        </ButtonGroup>
      </div>
      {isOpen && (
        <div className="flex flex-wrap py-2 border rounded">
          {properties.map((childProp) => (
            <StylePropertyField key={childProp.getId()} prop={childProp} />
          ))}
        </div>
      )}
    </>
  );
}
