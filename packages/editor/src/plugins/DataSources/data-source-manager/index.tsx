import { FC } from "react";
import { DataSourceProvider, useDataSource } from "./provider";
import { WithEditor } from "@grapesjs/react";
import { Button } from "@repo/ui/components/ui/button";
import { DatabaseIcon, PlusIcon, RefreshCwIcon, VariableIcon } from "lucide-react";
import { generateId } from "@repo/ui/lib/generate-id";
import { DataSourceItems } from "./data-source-items";

export const DataSourceManager: FC = () => {
  return (
    <WithEditor>
      <DataSourceProvider>
        <DataSourceWrapper />
      </DataSourceProvider>
    </WithEditor>
  );
};

const DataSourceWrapper: FC = () => {
  const { add, sync } = useDataSource();
  const handleAddSource = () => {
    const id = generateId();
    add(
      id,
      [
        {
          id: generateId(),
          name: "testing",
        },
      ],
      { label: id },
    );
  };

  return (
    <div>
      <h2 className="h-11 border-b text-sm flex items-center px-2">
        <DatabaseIcon className="size-4 mr-1" />
        Data Source
        <Button variant={"ghost"} size={"icon-sm"} onClick={handleAddSource}>
          <PlusIcon />
        </Button>
        <Button variant="ghost" size="icon-sm" onClick={sync}>
          <RefreshCwIcon />
        </Button>
      </h2>
      <DataSourceItems />
    </div>
  );
};
