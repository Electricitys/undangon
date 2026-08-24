"use client";

import type {
  Property,
  PropertyComposite,
  PropertyRadio,
  PropertySelect,
  PropertySlider,
  PropertyStack,
} from "grapesjs";
import { Button } from "@repo/ui/components/ui/button";
import { PlusIcon, XIcon } from "lucide-react";
import { cn } from "@repo/ui/lib/utils";
import { HTMLProps } from "react";
import { useEditor } from "@grapesjs/react";

// Components & Hooks
import { BreakpointIndicator } from "./breakpoint/breakpoint-indicator";
import DataBindingButton from "./data-bind-button"; // Adjust path
import { useStyleDataBinding } from "./data-bind-button/use-data-binding";
import FieldDataBound from "./fields/field-data-bound";

// Input Sub-components
import FieldValue from "./fields/field-value";
import FieldRadio from "./fields/field-radio";
import FieldSelect from "./fields/field-select";
import FieldSlider from "./fields/field-slider";
import FieldFile from "./fields/field-file";
import FieldComposite from "./fields/field-composite";
import FieldStack from "./fields/field-stack";
import FieldColor from "./fields/field-color";
import FieldFontPicker from "./fields/field-font-picker";
import { fieldKindFor } from "./field-kind";

interface StylePropertyFieldProps extends HTMLProps<HTMLDivElement> {
  prop: Property;
  customField?: StylePropertyCustomField;
}

export type StylePropertyCustomField = {
  fontPicker: typeof FieldFontPicker;
};

export default function StylePropertyField({
  prop,
  className,
  ...rest
}: StylePropertyFieldProps) {
  const label = prop.getLabel();
  const type = prop.getType();
  const defValue = prop.getDefaultValue();
  const canClear = prop.canClear();
  /**
   * Whether this property offers a data binding.
   *
   * Derived from the property's **type**, not only from the config flag. Two colour
   * properties carry `canRef: true` in `default-undangon-style-manager-config.ts`,
   * but the colour *children* of `border`, `box-shadow`, `text-shadow` and
   * `background` are built by GrapesJS and carry no flag — and they render through
   * this very component, because `FieldComposite` and `FieldStack` recurse back into
   * it. So keying on `type === "color"` is what makes every colour input in the
   * panel bindable, with nothing to configure per property.
   */
  const canRef = prop.attributes["canRef"] ?? type === "color";
  const propertyName = prop.getName();
  const editor = useEditor();

  const {
    isDataBound,
    boundPath,
    boundKey,
    boundData,
    repeats,
    bindData,
    bindInRepeat,
    clearBinding,
  } = useStyleDataBinding(propertyName);

  /**
   * ## The value, split into the two things it was conflated with
   *
   * GrapesJS puts an **inherited** value into the property as well as an own one:
   * `StyleManager.__upProp` falls back to `parentStyles` when the current target
   * has no declaration, and under mobile-first (`mediaCondition: "min-width"`)
   * the base rule is a *parent* of the Laptop rule. So a single `getValue()` says
   * "20px" whether that 20px was set here or on the phone.
   *
   * That conflation was the clear bug. Emptying the box removed the declaration,
   * `__upProp` immediately refilled the property from the wider breakpoint, and
   * the old `useEffect(…, [propGetValue()])` copied it straight back into the
   * input — which reads exactly like "it went back to the last saved value".
   *
   * `hasValue({ noParent: true })` and `hasValueParent()` are the discriminator,
   * and `index.tsx` already uses the same pair to draw the sector dots. Now the
   * input agrees with the dot and with the `BreakpointIndicator` beside it.
   *
   * **Derived on render, not stored.** There is no `useState` and no sync effect
   * any more: a `Property` is a live Backbone model and this component already
   * re-renders on every `style:custom`, so reading it is both simpler and always
   * right. The only local state is the *draft* inside the field being typed into,
   * which is what a sync must never overwrite.
   */
  const fullValue = String(prop.getFullValue() ?? "");
  const ownValue = prop.hasValue({ noParent: true }) ? fullValue : "";
  const inheritedValue = prop.hasValueParent() ? fullValue : "";
  /** What the older, write-on-change fields show: whatever is in effect. */
  const effectiveValue = ownValue || inheritedValue;

  /**
   * The escape hatch for values the property cannot hold — `calc()`, `var()`, an
   * unknown unit, a keyword this property does not list. Handed to the field
   * rather than done inside it, because it needs the editor and every
   * `useEditor` variant throws outside `EditorInstanceProvider`.
   *
   * `addStyle` targets the current media the same way the rest of the panel does;
   * the trigger is what tells the breakpoint snapshot and the sibling fields to
   * re-read, since the property model does not know about this value. Mirrors
   * `breakpoint/breakpoint-indicator.tsx`'s *copy here*.
   */
  const writeRaw = (val: string) => {
    const selected = editor.getSelected();
    if (!selected) return;
    const style = { [propertyName]: val };
    selected.addStyle(style);
    editor.trigger(`component:styleUpdate:${propertyName}`, selected, { style });
  };

  const handleChange = (val: string) => {
    if (val === "") {
      // `clear()`, never `setValue("")`. `setValue` is `@private`, skips `_up`,
      // and on a composite leaves the children intact — after which
      // `__getFullValue` *derives* the old shorthand back from them and writes it
      // straight to the rule. `clear()` is also the only call that resets a
      // stack's layers.
      prop.clear();
      return;
    }
    prop.upValue(val);
  };

  const handleClear = () => {
    if (isDataBound) clearBinding();
    prop.clear(); // Wipes standard value
  };

  /** One answer, read by the renderer below and by the label rule above it. */
  const kind = fieldKindFor(
    { name: propertyName, type },
    { isDataBound: isDataBound && !!boundPath },
  );

  const sharedProps = {
    prop,
    value: effectiveValue,
    localValue: effectiveValue,
    defValue,
    valueWithDef: effectiveValue || defValue,
    onChange: handleChange,
    handleChange,
    ownValue,
    inheritedValue,
    onRaw: writeRaw,
  };

  const renderField = () => {
    /**
     * ⚠️ A bound property renders as a **binding**, not as its own input.
     *
     * This was commented out, and the consequence was silent: a style-bound `color`
     * still rendered the ordinary colour input, so the first click on it wrote a
     * plain hex string over the resolver and the binding was gone — with the canvas
     * looking exactly as intended. `FieldDataBound` shows what it is bound to and
     * offers the one action that makes sense on it.
     */
    if (kind === "bound" && boundPath) {
      /**
       * A column binding's `path` is the bare column name, so on its own it reads
       * as `colour` with no clue which repeat it came from. Prefixed with the
       * repeat's label when there is one.
       */
      const scope = repeats.find(
        (repeat) => repeat.collectionId === boundData?.collectionId,
      );
      return (
        <FieldDataBound
          path={scope ? `${scope.label} · ${boundPath}` : boundPath}
          onClear={handleClear}
        />
      );
    }

    /**
     * ⚠️ Routed by `fieldKindFor`, not by a `switch` here.
     *
     * The compact arrangement drops the text label above a field whose control
     * already carries a glyph, and "which fields those are" is exactly "which
     * render through `FieldValue`". Deciding that in two places is how a field ends
     * up with a glyph *and* a redundant label, or with neither. See `field-kind.ts`.
     *
     * `z-index` and `rotate` land on `value` through the fallback: `PropertyFactory`
     * has no definition for either, so their type is `''`, and they are exactly the
     * two a designer reaches for after free positioning.
     */
    switch (kind) {
      case "font-family":
        return (
          <FieldFontPicker {...sharedProps} prop={prop as PropertySelect} />
        );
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
        return <FieldValue {...sharedProps} prop={prop} />;
    }
  };

  return (
    <div
      {...rest}
      /**
       * `className` is destructured out of `rest` on purpose. It used to ride
       * along in the spread, where this attribute — declared *after* it —
       * overwrote it, so a caller-supplied class was silently dropped and every
       * field was locked to whatever `isFull()` picked. Passing it as `cn`'s last
       * argument is what lets an arrangement widen one field: `cn` is
       * tailwind-merge, so a `w-full` from a caller displaces the `w-1/2` here
       * rather than fighting it for specificity.
       */
      className={cn(
        "mb-3 px-2",
        prop.isFull() ? "w-full" : "w-1/2",
        className,
      )}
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
          <DataBindingButton
            isDataBound={isDataBound}
            boundPath={boundPath}
            boundKey={boundKey}
            repeats={repeats}
            onBind={bindData}
            onBindInRepeat={bindInRepeat}
            onClear={handleClear}
          />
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
