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

export default function StyleManager({ sectors }: StyleManagerProps) {
  return (
    <BreakpointStylesProvider>
      <div className="gjs-custom-style-manager text-left">
        <Accordion type="multiple">
          {sectors.map((sector) => {
            const properties = sector.getProperties();
            const { here, elsewhere } = sectorMark(properties);
            return (
              <AccordionItem key={sector.getId()} value={sector.getId()}>
                <AccordionTrigger className="px-2 py-2">
                  <div className="flex items-center gap-2">
                    {sector.getName()}
                    {(here || elsewhere) && (
                      <div
                        title={
                          here
                            ? "Set on this breakpoint"
                            : "Set on another breakpoint"
                        }
                        className={cn(
                          "size-2 rounded-full",
                          here
                            ? "bg-primary"
                            : "border border-muted-foreground",
                        )}
                      />
                    )}
                  </div>
                </AccordionTrigger>
                <AccordionContent className="flex flex-wrap">
                  {properties.map((prop) => {
                    return (
                      <StylePropertyField key={prop.getId()} prop={prop} />
                    );
                  })}
                </AccordionContent>
              </AccordionItem>
            );
          })}
        </Accordion>
      </div>
    </BreakpointStylesProvider>
  );
}
