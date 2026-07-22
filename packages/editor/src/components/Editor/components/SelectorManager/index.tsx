import { SelectorsResultProps, useEditor } from "@grapesjs/react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/components/ui/select";
import {
  MouseOffIcon,
  PlusIcon,
  SquareDashedMousePointerIcon,
  SquareMousePointerIcon,
} from "lucide-react";
import { Button } from "@repo/ui/components/ui/button";
import { Separator } from "@repo/ui/components/ui/separator";
import { SelectorItem } from "./selectors-item";
import { Tabs, TabsList, TabsTrigger } from "@repo/ui/components/ui/tabs";
import { Component } from "grapesjs";
import { useEffect, useState } from "react";

export default function SelectorManager({
  selectors,
  selectedState,
  states,
  targets,
  setState,
  addSelector,
  removeSelector,
}: Omit<SelectorsResultProps, "Container">) {
  const gjs = useEditor();
  const addNewSelector = () => {
    const next = selectors.length + 1;
    addSelector({ name: `new-${next}` });
  };

  const [selected, setSelected] = useState<Component[]>([]);

  const targetStr = selected.map((c) => `${c.get("tagName")}#${c.getId()}`).join(", ");

  useEffect(() => {
    const handleSelect = () => {
      setSelected(gjs.getSelectedAll());
    };
    handleSelect();
    gjs.on("component:select", handleSelect);
    gjs.on("component:deselected", handleSelect);
    return () => {
      gjs.off("component:select", handleSelect);
      gjs.off("component:deselected", handleSelect);
    };
  }, [selectedState]);

  return (
    <Tabs value={selectedState}>
      <div className="gjs-custom-selector-manager p-2 flex flex-col gap-2 text-left">
        <TabsList className="w-full">
          {[
            {
              label: "Neutral",
              value: "",
              icon: MouseOffIcon,
            },
            {
              label: "Hover",
              value: "hover",
              icon: SquareDashedMousePointerIcon,
            },
            {
              label: "Active",
              value: "active",
              icon: SquareMousePointerIcon,
            },
          ].map(({ label, value, icon: Icon }, idx) => (
            <TabsTrigger
              key={idx}
              value={value}
              onClick={() => {
                setState(value);
              }}
            >
              <Icon />
              {label}
            </TabsTrigger>
          ))}
        </TabsList>
        <div className="flex items-center gap-2 flex-wrap p-2 border rounded min-h-11.25">
          {targetStr ? (
            <Button
              type="button"
              className="text-xs p-2 size-6"
              variant={"outline"}
              onClick={addNewSelector}
            >
              <PlusIcon size={0.5} />
            </Button>
          ) : (
            <div className="opacity-70">Select a component</div>
          )}
          {selectors.map((selector) => (
            <SelectorItem
              key={selector.toString()}
              selector={selector}
              onAdd={addSelector}
              onRemove={() => removeSelector(selector)}
            />
          ))}
        </div>
        <div className="text-xs">
          Selected: <span className="opacity-70">{targetStr || "None"}</span>
        </div>
      </div>
    </Tabs>
  );
}
