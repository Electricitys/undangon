import { FC } from "react";
import { DataSourceProvider, useDataSource } from "./provider";
import { WithEditor } from "@grapesjs/react";
import { Button } from "@repo/ui/components/ui/button";
import { PlusIcon } from "lucide-react";
import { generateId } from "@repo/ui/lib/generate-id";
import {
  ItemActions,
  ItemHeader,
  ItemMedia,
  Item,
} from "@repo/ui/components/ui/item";
import { DataSource } from "grapesjs";
import { DataRecordField } from "./data-record-field";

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
  const { resources, add } = useDataSource();
  const handleAddSource = () => {
    add(generateId(), [
      {
        id: "record-1",
        type: "text",
        value: "New Value",
        defaultValue: "",
        placeholder: "",
      },
    ]);
  };
  const handleAddRecord = (source: DataSource) => {
    source.addRecord({
      id: `record-${source.records.length + 1}`,
      type: "text",
      value: "New Value",
      defaultValue: "",
      placeholder: "",
    });
  };

  return (
    <div>
      <h2 className="h-11 border-b text-sm flex items-center px-2">
        Data Source
        <Button variant={"ghost"} size={"icon-sm"} onClick={handleAddSource}>
          <PlusIcon />
        </Button>
      </h2>
      {resources.map((item) => {
        return (
          <Item key={item.id} className="px-2">
            <ItemHeader>
              <ItemMedia>{item.id}</ItemMedia>
              <ItemActions>
                <Button
                  variant={"ghost"}
                  size={"icon-sm"}
                  onClick={() => handleAddRecord(item)}
                >
                  <PlusIcon />
                </Button>
              </ItemActions>
            </ItemHeader>
            {item.getRecords().map((record) => (
              <DataRecordField key={record.id} record={record} />
            ))}
          </Item>
        );
      })}
    </div>
  );
};
