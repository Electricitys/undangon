import * as React from "react";
import { StylesResultProps } from "@grapesjs/react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@repo/ui/components/ui/accordion";
import { cn } from "@repo/ui/lib/utils";
import StylePropertyField, {
  StylePropertyCustomField,
} from "./style-property-field";
import { Property } from "grapesjs";
import { BreakpointStylesProvider } from "./breakpoint/breakpoint-styles-context";
import { useLocalStorage } from "../../../../hooks/use-local-storage";
import {
  DESIGN_GROUPS,
  propertyIndex,
  resolveGroups,
  type ArrangementControl,
} from "./arrangements";
import { ConstraintPad } from "./controls/constraint-pad";
import {
  PANEL_MODE_DEFAULT,
  PANEL_MODE_KEY,
  coercePanelMode,
  type PanelMode,
} from "./panel-mode";
import { StylePanelModeSwitcher } from "./mode-switcher";

export type StyleManagerConfig = {
  customField?: StylePropertyCustomField;
};

type StyleManagerProps = Omit<StylesResultProps, "Container">;

/**
 * How much of a sector's contents is set, and where.
 *
 * `hasValue()` alone answers "is there a value visible here", which is true for
 * anything inherited from a narrower breakpoint — so a sector you have never
 * touched on Laptop still lit up, and the dot meant nothing on three viewports
 * out of four. `{ noParent: true }` is the honest question, and the two answers
 * get two different marks: filled for set on *this* breakpoint, a ring for a
 * value that is only coming from elsewhere.
 */
const sectorMark = (properties: Property[]) => {
  let here = false;
  let elsewhere = false;

  for (const prop of properties) {
    if (prop.hasValue({ noParent: true })) here = true;
    else if (prop.hasValue()) elsewhere = true;
  }

  return { here, elsewhere };
};

/**
 * One collapsible section of the panel — the chrome both modes share.
 *
 * Extracted rather than duplicated so a sector and a design group cannot drift
 * apart: the same mark dot, the same trigger, the same wrapped field list, the same
 * `StylePropertyField`. What differs between the modes is only *which properties
 * are grouped together*, which is exactly what `arrangements.ts` declares.
 */
/**
 * Which design groups start open.
 *
 * ⚠️ Derived from the **static** group list, never from the resolved groups. Radix
 * reads `defaultValue` once, on the accordion's first mount — and on that first
 * render `StylesProvider` has not supplied its sectors yet, so anything derived
 * from the resolved groups is `[]` and every group opens collapsed. Measured: it
 * did exactly that. Ids with no matching item are simply held in state until one
 * appears, so naming all of them up front is safe.
 */
const DEFAULT_OPEN_GROUPS = DESIGN_GROUPS.filter(
  (group) => group.defaultOpen,
).map((group) => group.id);

const PanelGroup: React.FC<{
  value: string;
  label: string;
  properties: Property[];
  /** Per-property width classes from the arrangement, if any. */
  widths?: Readonly<Record<string, string>>;
  /** A bespoke control the group renders above its fields. */
  control?: ArrangementControl;
}> = ({ value, label, properties, widths, control }) => {
  const { here, elsewhere } = sectorMark(properties);

  return (
    <AccordionItem value={value}>
      <AccordionTrigger className="px-2 py-2">
        <div className="flex items-center gap-2">
          {label}
          {(here || elsewhere) && (
            <div
              title={
                here ? "Set on this breakpoint" : "Set on another breakpoint"
              }
              className={cn(
                "size-2 rounded-full",
                here ? "bg-primary" : "border border-muted-foreground",
              )}
            />
          )}
        </div>
      </AccordionTrigger>
      {/*
        `min-w-0` is load-bearing, not tidying. The right sidebar's ScrollArea
        forces Radix's `display: table` viewport wrapper back to `block` precisely
        so one unshrinkable child cannot push the panel wider than its viewport —
        and a flex row of fields is exactly that child if its automatic minimum is
        left at `auto`. See the docblock in `SideBar/block-details.tsx`.
      */}
      <AccordionContent className="flex flex-wrap min-w-0">
        {control === "constraint-pad" && <ConstraintPad />}
        {properties.map((prop) => (
          <StylePropertyField
            key={prop.getId()}
            prop={prop}
            className={widths?.[prop.getName()]}
          />
        ))}
      </AccordionContent>
    </AccordionItem>
  );
};

/**
 * The Style panel, in one of two arrangements over one set of properties.
 *
 * `BreakpointStylesProvider` wraps **both** modes, and has to: it exists so
 * `readBreakpoints` makes three `Css.getIdRule` calls once per panel instead of
 * ~200 across forty-odd fields.
 */
export default function StyleManager({ sectors }: StyleManagerProps) {
  const [storedMode, setStoredMode] = useLocalStorage<PanelMode>(
    PANEL_MODE_KEY,
    PANEL_MODE_DEFAULT,
  );
  // Coerced on the way out as well as in — `localStorage` is untrusted, and a mode
  // the panel cannot render would leave the sidebar blank with no error anywhere.
  const mode = coercePanelMode(storedMode);

  const groups = resolveGroups(DESIGN_GROUPS, propertyIndex(sectors));

  return (
    <BreakpointStylesProvider>
      <div className="gjs-custom-style-manager text-left">
        <StylePanelModeSwitcher mode={mode} onMode={setStoredMode} />

        {mode === "design" ? (
          <Accordion type="multiple" defaultValue={DEFAULT_OPEN_GROUPS}>
            {groups.map(({ group, properties }) => (
              <PanelGroup
                key={group.id}
                value={group.id}
                label={group.label}
                properties={properties}
                widths={group.widths}
                control={group.control}
              />
            ))}
          </Accordion>
        ) : (
          <Accordion type="multiple">
            {sectors.map((sector) => (
              <PanelGroup
                key={sector.getId()}
                value={sector.getId()}
                label={sector.getName()}
                properties={sector.getProperties()}
              />
            ))}
          </Accordion>
        )}
      </div>
    </BreakpointStylesProvider>
  );
}
