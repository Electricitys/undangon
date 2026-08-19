"use client";

import { FC, useCallback, useEffect, useState } from "react";
import { WithEditor, useEditor as useEditorInstance } from "@grapesjs/react";
import { ScrollArea } from "@repo/ui/components/ui/scroll-area";
import { Label } from "@repo/ui/components/ui/label";
import { Slider } from "@repo/ui/components/ui/slider";
import { Switch } from "@repo/ui/components/ui/switch";
import { Separator } from "@repo/ui/components/ui/separator";
import {
  InputGroup,
  InputGroupButton,
  InputGroupInput,
} from "@repo/ui/components/ui/input-group";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@repo/ui/components/ui/toggle-group";
import { ImageIcon, XIcon } from "lucide-react";
import { FRAME_BOUNDS, FRAME_BREAKPOINT_PX } from "../../layout";
import { readLayout, writeLayout, type LayoutState } from "./state";

/**
 * The Layout panel: whether this design stretches on a wide screen, or is held
 * in a phone-width column with a backdrop behind it.
 *
 * Everything here writes to the wrapper through `writeLayout`, so a change is an
 * ordinary undoable model edit that the existing save picks up. Nothing in this
 * panel knows how the frame is rendered — `layout/frame-css.ts` owns the
 * published page and `layout/frame-canvas-css.ts` the canvas.
 *
 * ## Why the local mirror
 *
 * State is read from the wrapper once and then held here, rather than re-read on
 * every render. Two reasons: a slider that round-trips through the model on every
 * pointer frame stutters, and `writeLayout` deliberately does **not** persist the
 * frame settings while the mode is responsive — so the mirror is what makes
 * toggling off to compare and back on again lossless within a session.
 *
 * It is re-synced on undo/redo, which is the one way the wrapper changes without
 * this panel doing it.
 */
const LayoutPanel: FC = () => {
  const editor = useEditorInstance();
  const [state, setState] = useState<LayoutState>(() => readLayout(editor));

  const resync = useCallback(() => setState(readLayout(editor)), [editor]);

  useEffect(() => {
    editor.on("undo redo", resync);
    return () => {
      editor.off("undo redo", resync);
    };
  }, [editor, resync]);

  const patch = (next: Partial<LayoutState>) => {
    setState((prev) => {
      const merged = { ...prev, ...next };
      writeLayout(editor, merged);
      return merged;
    });
  };

  const framed = state.mode === "frame";

  return (
    <ScrollArea className="grow h-px">
      <div className="flex flex-col gap-4 p-3">
        <div className="flex flex-col gap-2">
          <Label>Layout</Label>
          <ToggleGroup
            type="single"
            variant="outline"
            size="sm"
            className="w-full"
            value={state.mode}
            onValueChange={(mode) =>
              mode && patch({ mode: mode as LayoutState["mode"] })
            }
          >
            <ToggleGroupItem value="responsive" className="grow">
              Responsive
            </ToggleGroupItem>
            <ToggleGroupItem value="frame" className="grow">
              Mobile frame
            </ToggleGroupItem>
          </ToggleGroup>
          <p className="text-xs text-muted-foreground">
            {framed
              ? `Above ${FRAME_BREAKPOINT_PX}px the design is held in a centred column with a backdrop behind it. On a phone it is unchanged.`
              : "The design stretches. Use the tablet and laptop viewports to decide what happens at each width."}
          </p>
        </div>

        <Separator />

        <fieldset
          disabled={!framed}
          className="flex flex-col gap-4 disabled:opacity-50"
        >
          <NumberSlider
            label="Column width"
            unit="px"
            bounds={FRAME_BOUNDS.w}
            step={2}
            value={state.w}
            onChange={(w) => patch({ w })}
          />
          <NumberSlider
            label="Corner radius"
            unit="px"
            bounds={FRAME_BOUNDS.radius}
            value={state.radius}
            onChange={(radius) => patch({ radius })}
          />

          <div className="flex items-center justify-between">
            <Label htmlFor="srg-frame-shadow">Shadow</Label>
            <Switch
              id="srg-frame-shadow"
              checked={state.shadow === 1}
              onCheckedChange={(on) => patch({ shadow: on ? 1 : 0 })}
            />
          </div>

          <Separator />

          <div className="flex flex-col gap-2">
            <Label htmlFor="srg-backdrop-color">Backdrop colour</Label>
            <InputGroup>
              <InputGroupInput
                id="srg-backdrop-color"
                placeholder="#111114"
                value={state.color}
                onChange={(e) => patch({ color: e.target.value })}
              />
              {/*
               * A native swatch rather than the popover picker used in the Data
               * Sources panel: this is one opaque colour behind an image, and the
               * text field is still there for anyone who wants `rgb()` or a
               * keyword. `safeColor` is what decides which of those reach the
               * page.
               */}
              <input
                type="color"
                aria-label="Pick backdrop colour"
                className="size-8 shrink-0 cursor-pointer rounded-sm border bg-transparent"
                value={/^#[0-9a-f]{6}$/i.test(state.color) ? state.color : "#111114"}
                onChange={(e) => patch({ color: e.target.value })}
              />
            </InputGroup>
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="srg-backdrop-image">Backdrop image</Label>
            <InputGroup>
              <InputGroupInput
                id="srg-backdrop-image"
                placeholder="Image URL"
                value={state.image}
                onChange={(e) => patch({ image: e.target.value })}
              />
              {state.image ? (
                <InputGroupButton
                  onClick={() => patch({ image: "" })}
                  title="Remove backdrop image"
                >
                  <XIcon size={14} />
                </InputGroupButton>
              ) : null}
              {/*
               * `apps/web` replaces the Asset Manager with the full library, so
               * this one call gets a designer the real picker without this
               * package knowing anything about it — the same trade
               * `DataSources/.../controls.tsx` makes.
               */}
              <InputGroupButton
                onClick={() =>
                  editor.AssetManager.open({
                    select(asset, complete) {
                      patch({ image: asset.getSrc() });
                      if (complete) editor.AssetManager.close();
                    },
                  })
                }
                title="Choose from assets"
              >
                <ImageIcon size={14} />
              </InputGroupButton>
            </InputGroup>
          </div>

          <fieldset
            disabled={!state.image}
            className="flex flex-col gap-4 disabled:opacity-50"
          >
            <NumberSlider
              label="Backdrop blur"
              unit="px"
              bounds={FRAME_BOUNDS.blur}
              value={state.blur}
              onChange={(blur) => patch({ blur })}
            />
            <NumberSlider
              label="Backdrop dim"
              unit="%"
              bounds={FRAME_BOUNDS.dim}
              value={state.dim}
              onChange={(dim) => patch({ dim })}
            />
          </fieldset>
        </fieldset>
      </div>
    </ScrollArea>
  );
};

const NumberSlider: FC<{
  label: string;
  unit: string;
  bounds: [number, number];
  step?: number;
  value: number;
  onChange: (value: number) => void;
}> = ({ label, unit, bounds, step = 1, value, onChange }) => (
  <div className="flex flex-col gap-2">
    <div className="flex items-center justify-between">
      <Label>{label}</Label>
      <span className="text-xs text-muted-foreground tabular-nums">
        {value}
        {unit}
      </span>
    </div>
    <Slider
      min={bounds[0]}
      max={bounds[1]}
      step={step}
      value={[value]}
      onValueChange={([next]) => onChange(next ?? value)}
    />
  </div>
);

/**
 * Guarded, because the sidebar renders every plugin's panel lazily but this one
 * reads the wrapper on mount — and `useEditorInstance` throws rather than
 * returning null when the instance is missing. The same guard `Layout/index.tsx`
 * applies to `renderToCanvas`, for the same reason.
 */
export const LayoutPluginContent: FC = () => (
  <WithEditor>
    <LayoutPanel />
  </WithEditor>
);
