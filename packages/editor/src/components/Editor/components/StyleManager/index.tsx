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
import { FreePositionToggle } from "./controls/free-position-toggle";
import { FreeformToggle } from "./controls/freeform-toggle";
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
const SectorGroup: React.FC<{
  value: string;
  label: string;
  properties: Property[];
}> = ({ value, label, properties }) => {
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
        {properties.map((prop) => (
          <StylePropertyField key={prop.getId()} prop={prop} />
        ))}
      </AccordionContent>
    </AccordionItem>
  );
};

/**
 * One section of the Design arrangement — **always open**, no chevron, no Radix.
 *
 * ## Why this is not an accordion
 *
 * Collapsing was costing more than it bought. A designer opens this panel dozens of
 * times a day and the state they want is almost always "show me the fields", so
 * every session began by expanding the same groups again. An always-open group
 * needs no animation, no remembered state and no first-mount `defaultValue` — which
 * is what the accordion got wrong badly enough to need its own regression test:
 * Radix reads `defaultValue` once, and on that first render `StylesProvider` has no
 * sectors yet, so every group opened collapsed.
 *
 * ## The header carries the set-here signal
 *
 * Three type colours rather than a dot: solid when something in the group is set on
 * this breakpoint, dimmed when it is set on another, muted when it is set nowhere.
 * That is the read that makes Figma's *Stroke* and *Effects* recede while *Position*
 * and *Fill* stay present — the panel says where the work is before a word is read.
 *
 * A dot survives for **`elsewhere` only**: "set on a breakpoint you are not looking
 * at" is the surprising state, and a colour step alone cannot separate it from
 * plain emphasis.
 */
const DesignSection: React.FC<{
  id: string;
  label: string;
  properties: Property[];
  /** Per-property width classes from the arrangement, if any. */
  widths?: Readonly<Record<string, string>>;
  /** A bespoke control the group renders above its fields. */
  control?: ArrangementControl;
}> = ({ id, label, properties, widths, control }) => {
  const { here, elsewhere } = sectorMark(properties);

  return (
    <section
      data-style-group={id}
      className="border-b border-border/60 px-1.5 py-2.5 last:border-b-0"
    >
      <header
        data-style-header=""
        title={
          here
            ? "Set on this breakpoint"
            : elsewhere
              ? "Set on another breakpoint"
              : undefined
        }
        className={cn(
          "mb-2 flex items-center gap-1.5 px-1.5 text-xs font-medium",
          "transition-colors duration-150 ease-in-out",
          here
            ? "text-foreground"
            : elsewhere
              ? "text-foreground/70"
              : "text-muted-foreground",
        )}
      >
        {label}
        {elsewhere && !here && (
          <span className="size-1.5 rounded-full border border-muted-foreground" />
        )}
      </header>

      {/* `min-w-0`: see the note on `SectorGroup`. Same ScrollArea trap. */}
      <div className="flex flex-wrap min-w-0">
        {control === "position-controls" && (
          <>
            <FreePositionToggle />
            <ConstraintPad />
          </>
        )}
        {control === "layout-controls" && <FreeformToggle />}
        {properties.map((prop) => (
          <StylePropertyField
            key={prop.getId()}
            prop={prop}
            className={widths?.[prop.getName()]}
            density="compact"
            hideLabel={
              prop.getLabel().toLowerCase() === label.toLowerCase()
            }
          />
        ))}
      </div>
    </section>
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
          groups.map(({ group, properties }) => (
            <DesignSection
              key={group.id}
              id={group.id}
              label={group.label}
              properties={properties}
              widths={group.widths}
              control={group.control}
            />
          ))
        ) : (
          <Accordion type="multiple">
            {sectors.map((sector) => (
              <SectorGroup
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
