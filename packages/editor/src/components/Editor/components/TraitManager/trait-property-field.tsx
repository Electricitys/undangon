import * as React from "react";
import { useEditor } from "@grapesjs/react";
import type { Trait } from "grapesjs";
import { Input } from "@repo/ui/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/components/ui/select";
import { InputColor } from "@repo/ui/components/ui/seragam/input-color";
import { Button } from "@repo/ui/components/ui/button";
import { cn } from "@repo/ui/lib/utils";
import { Label } from "@repo/ui/components/ui/label";
import { Switch } from "@repo/ui/components/ui/switch";
import { ImageIcon } from "lucide-react";
import { MEDIA_PICK_COMMAND } from "../../../../plugins/VideoEmbed/picker-plugin";
import { ContentBindButton } from "../ContentBinding/content-bind-button";
import { useContentBinding } from "../ContentBinding/use-content-binding";
import FieldDataBound from "../StyleManager/fields/field-data-bound";

interface StylePropertyFieldProps extends React.HTMLProps<HTMLDivElement> {
  trait: Trait;
}

export default function TraitPropertyField({
  trait,
  ...rest
}: StylePropertyFieldProps) {
  const editor = useEditor();
  const handleChange = (value: string) => {
    trait.setValue(value);
  };

  const onChange = (ev: any | string) => {
    if (typeof ev !== "object") {
      handleChange(ev);
    } else {
      handleChange(ev.target.value);
    }
  };

  const handleButtonClick = () => {
    const command = trait.get("command");
    if (command) {
      if (typeof command === "string") {
        editor.runCommand(command);
      } else {
        command(editor, trait);
      }
    }
  };

  const type = trait.getType();
  const defValue = trait.getDefault() || trait.attributes.placeholder;
  const value = trait.getValue();

  // Custom flags set by the DataSources GrapesJS plugin. GrapesJS types
  // `attributes` as `Partial<TraitProperties>`, which does not admit extra keys,
  // but it accepts and preserves them at runtime.
  const traitFlags = trait.attributes as Record<string, unknown>;

  // Only traits declaring `canRef` offer content binding — today `content` on
  // text and `src` on image and self-hosted video.
  const canRef = traitFlags["canRef"];

  /**
   * The other half of "where does this value come from": a file in the asset
   * library, beside the field it could be bound to instead.
   *
   * The picker itself already existed — as a canvas double-click on an image,
   * and as a `button` trait on Lottie — but neither is discoverable from the
   * panel where the source is actually named, and neither covered audio at all.
   * The flag rides `trait.attributes` the same way `canRef` and `bindOnly` do.
   */
  const canPickAsset = traitFlags["canPickAsset"];
  const {
    isBindable,
    bound,
    sources,
    contentFields,
    repeats,
    bind,
    bindContentField,
    bindInRepeat,
    clear,
    setFormat,
    previewValue,
    isFormattable,
  } = useContentBinding(trait.getName());
  const showBindButton = Boolean(canRef) && isBindable;

  let inputToRender = (
    <Input
      placeholder={defValue}
      value={value}
      onChange={onChange}
      className="w-full"
    />
  );

  switch (type) {
    case "select":
      {
        inputToRender = (
          <Select
            value={value}
            onValueChange={(value) => {
              if ([false, "null"].indexOf(value) > -1) {
                onChange(value);
              } else if ([false, "", "null"].indexOf(value) > -1) {
                onChange(undefined);
              } else {
                onChange(value);
              }
            }}
          >
            <SelectTrigger className="w-full">
              <SelectValue placeholder={trait.getName()} />
            </SelectTrigger>
            <SelectContent>
              {trait.getOptions().map((option) => (
                <SelectItem
                  key={trait.getOptionId(option)}
                  value={trait.getOptionId(option)}
                >
                  {trait.getOptionLabel(option)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        );
      }
      break;
    case "color":
      {
        inputToRender = (
          <InputColor
            placeholder={defValue}
            value={value}
            onChange={onChange}
          />
        );
      }
      break;
    case "checkbox":
      {
        inputToRender = (
          <div className="flex gap-2 item-center justify-between">
            <Label htmlFor={`${trait.getId()}`}>{trait.getLabel()}</Label>
            <Switch
              id={`${trait.getId()}`}
              checked={value}
              onCheckedChange={(value) => trait.setValue(value)}
            />
          </div>
        );
      }
      break;
    case "button":
      {
        inputToRender = (
          <Button className="w-full" onClick={handleButtonClick}>
            {trait.getLabel()}
          </Button>
        );
      }
      break;
  }

  // A bound trait must not render its normal input: it would display the
  // *resolved* value, and any keystroke would write a plain string — which is
  // exactly what drops the resolver and silently unbinds.
  if (bound) {
    inputToRender = (
      <FieldDataBound
        path={bound.path}
        onClear={clear}
        // The format row appears only for a date binding, and only on `content`.
        // ⚠️ Both halves are needed: `setFormat` refuses a non-`content` trait, so
        // passing it unconditionally drew a live-looking picker on an image's
        // `src` whose every click did nothing. [ADR 0034].
        control={bound.control}
        format={bound.format}
        onFormatChange={isFormattable ? setFormat : undefined}
        previewValue={previewValue}
      />
    );
  } else if (traitFlags["bindOnly"]) {
    inputToRender = (
      <Input
        value=""
        readOnly
        onChange={() => {}}
        placeholder="Edit on canvas, or bind to a field"
        className="w-full"
      />
    );
  }

  return (
    <div {...rest} className={cn("mb-3 px-1 w-full")}>
      {/*
        `button` joins `checkbox` in carrying its own label: the control below is
        rendered with `trait.getLabel()` as its text, so the row above would
        repeat it verbatim — "Choose Animation" over a button reading "Choose
        animation". A button states its own action.
      */}
      {type !== "checkbox" && type !== "button" && (
        <div className={cn("flex mb-2 items-center gap-1")}>
          <Label className="grow capitalize">{trait.getLabel()}</Label>
          {/*
            Hidden rather than disabled while bound: a bound trait renders
            `FieldDataBound` below, whose clear button is the way back — and
            picking a file over a resolver is the exact write that silently
            unbinds, which is why `assetTypesFor` refuses it too.
          */}
          {Boolean(canPickAsset) && !bound && (
            <Button
              variant="ghost"
              size="icon-xs"
              title="Choose a file from your assets"
              onClick={() => editor.runCommand(MEDIA_PICK_COMMAND)}
            >
              <ImageIcon size={14} />
            </Button>
          )}
          {showBindButton && (
            <ContentBindButton
              contentFields={contentFields}
              sources={sources}
              repeats={repeats}
              boundPath={bound?.path}
              boundKey={bound?.key}
              onBindContentField={bindContentField}
              onBindPath={bind}
              onBindInRepeat={bindInRepeat}
              onClear={clear}
            />
          )}
        </div>
      )}
      {inputToRender}
    </div>
  );
}
