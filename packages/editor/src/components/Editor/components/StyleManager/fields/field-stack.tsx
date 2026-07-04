import type { PropertyStack } from "grapesjs";
import { Button } from "@repo/ui/components/ui/button";
import { Separator } from "@repo/ui/components/ui/separator";
import { ChevronDownIcon, ChevronUpIcon, XIcon } from "lucide-react";
import StylePropertyField from "../style-property-field"; // Adjust import path
import { BaseFieldProps } from "@repo/editor/types/base-field";

export default function FieldStack({ prop }: BaseFieldProps<PropertyStack>) {
  const layers = prop.getLayers();
  const isTextShadow = prop.getName() === "text-shadow";

  return (
    <div className="flex flex-col gap-2 border rounded min-h-13.5">
      {layers.map((layer, idx) => (
        <div key={layer.getId()}>
          <div className="flex gap-1 mx-2 pr-2 py-1 rounded-md items-center">
            <div className="flex flex-col">
              <Button
                size={"icon-sm"}
                variant={"ghost"}
                className="h-4"
                disabled={idx === 0}
                onClick={() => layer.move(layer.getIndex() - 1)}
              >
                <ChevronUpIcon size={0.7} />
              </Button>
              <Button
                size={"icon-sm"}
                variant={"ghost"}
                className="h-4"
                disabled={layers.length === idx + 1}
                onClick={() => layer.move(layer.getIndex() + 1)}
              >
                <ChevronDownIcon size={0.7} />
              </Button>
            </div>
            <button className="grow" onClick={() => layer.select()}>
              {layer.getLabel()}
            </button>
            <div
              className="bg-white min-w-4.25 min-h-4.25 text-black text-sm flex justify-center"
              style={layer.getStylePreview({
                number: { min: -3, max: 3 },
                camelCase: true,
              })}
            >
              {isTextShadow && "T"}
            </div>
            <Button
              size={"icon-sm"}
              variant={"ghost"}
              onClick={() => layer.remove()}
            >
              <XIcon size={0.7} />
            </Button>
          </div>
          <Separator />
          {layer.isSelected() && (
            <div className="p-2 flex flex-wrap">
              {prop.getProperties().map((childProp) => (
                <StylePropertyField key={childProp.getId()} prop={childProp} />
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
