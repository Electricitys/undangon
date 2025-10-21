import { FC, useState } from "react";
import { useVariable, VariableProvider } from "./provider";
import { useEditorMaybe, WithEditor } from "@grapesjs/react";
import { Button } from "@repo/ui/components/ui/button";
import { PlusIcon } from "lucide-react";
import { VariableState } from "../plugins/variable-manager/class";
import { VariableItem } from "./item";
import { useDisclosure } from "@/components/hooks/use-disclosure";
import { Input } from "@repo/ui/components/ui/input";
import { AddButton } from "./add-button";

const VariableWrapper: FC = () => {
  const editor = useEditorMaybe();
  const { variable: state, set, get } = useVariable();
  const globalState = get("globalData") as VariableState;
  console.log("varWrapper", state);
  const handleAddVariable = () => {};

  return (
    <div className="flex flex-col gap-3">
      <h2 className="h-11 border-b text-sm flex items-center px-2">
        Global Data
        <AddButton path="globalData" onSubmit={handleAddVariable} />
      </h2>
      {Object.entries(globalState).map(([key, value]) => {
        if (key === "_meta") {
          return null;
        }
        return <VariableItem key={key} path={`globalData.${key}`} />;
      })}
    </div>
  );
};

export const VariableManager: FC = () => {
  return (
    <WithEditor>
      <VariableProvider>
        <VariableWrapper />
      </VariableProvider>
    </WithEditor>
  );
};
