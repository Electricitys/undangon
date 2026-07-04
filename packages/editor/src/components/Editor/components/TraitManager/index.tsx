import * as React from "react";
import { TraitsResultProps } from "@grapesjs/react";
import TraitPropertyField from "./trait-property-field";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@repo/ui/components/ui/accordion";

export default function TraitManager({
  traits,
}: Omit<TraitsResultProps, "Container">) {
  return (
    <Accordion type="multiple">
      <div className="gjs-custom-trait-manager text-left mt-3">
        {!traits.length ? (
          <div>No properties available</div>
        ) : (
          <AccordionItem value={"traits"}>
            <AccordionTrigger className="px-2 py-2">
              <div className="gap-2">Properties</div>
            </AccordionTrigger>
            <AccordionContent className="flex flex-wrap px-1">
              {traits.map((trait) => (
                <TraitPropertyField key={trait.getId()} trait={trait} />
              ))}
            </AccordionContent>
          </AccordionItem>
        )}
      </div>
    </Accordion>
  );
}
