import { FC, Fragment } from "react";
import { DataSourceProvider, useDataSource } from "./provider";
import { WithEditor } from "@grapesjs/react";
import { Button } from "@repo/ui/components/ui/button";
import {
  CloudSyncIcon,
  PlusIcon,
  RefreshCwIcon,
  Trash2Icon,
} from "lucide-react";
import { generateId } from "@repo/ui/lib/generate-id";
import {
  ItemActions,
  ItemHeader,
  ItemMedia,
  Item,
} from "@repo/ui/components/ui/item";
import {
  InputGroup,
  InputGroupInput,
} from "@repo/ui/components/ui/input-group";
import { DataSource } from "grapesjs";
import { DataRecordField } from "./data-record-field";
import { Separator } from "@repo/ui/components/ui/separator";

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
  const { resources, add, remove, addRecord, sync } = useDataSource();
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
    addRecord(source, {
      id: `record-${source.records.length + 1}-${generateId()}`,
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
        <Button variant="ghost" size="icon-sm" onClick={sync}>
          <RefreshCwIcon />
        </Button>
      </h2>
      {resources.map((item) => {
        return (
          <Fragment key={item.id}>
            <Item className="p-2 gap-2">
              <ItemHeader>
                <ItemMedia className="flex-1">
                  <InputGroup className="h-7 border-none bg-transparent shadow-none">
                    <InputGroupInput
                      className="h-7 text-xs font-bold p-0 focus-visible:ring-0"
                      defaultValue={item.id}
                      onBlur={(e) => {
                        const newId = e.target.value;
                        if (newId && newId !== item.id) {
                          item.set("id", newId);
                        }
                      }}
                    />
                  </InputGroup>
                </ItemMedia>
                <ItemActions className="gap-0">
                  <Button
                    variant={"ghost"}
                    size={"icon-sm"}
                    onClick={() => handleAddRecord(item)}
                  >
                    <PlusIcon />
                  </Button>
                  <Button
                    variant={"ghost"}
                    size={"icon-sm"}
                    className="text-destructive hover:text-destructive hover:bg-destructive/10"
                    onClick={() => remove(String(item.id))}
                  >
                    <Trash2Icon />
                  </Button>
                </ItemActions>
              </ItemHeader>
              {item.getRecords().map((record) => (
                <DataRecordField
                  key={record.id}
                  record={record}
                  sourceId={String(item.id)}
                />
              ))}
            </Item>
            <Separator />
          </Fragment>
        );
      })}
    </div>
  );
};
