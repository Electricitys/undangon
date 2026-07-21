"use client";

import slugify from "slugify";
import { useEditor } from "@grapesjs/react";
import { InlineEdit } from "@repo/ui/components/ui/inline-edit";
import { Separator } from "@repo/ui/components/ui/separator";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@repo/ui/components/ui/table";
import {
  ColumnDef,
  flexRender,
  getCoreRowModel,
  useReactTable,
} from "@tanstack/react-table";
import {
  DataRecord,
  DataSource,
  DataSourceSchema,
  type DataFieldSchemas,
} from "grapesjs";
import { FC, useEffect, useMemo, useState } from "react";
import { DataRecordField } from "./data-record-field";
import { Button } from "@repo/ui/components/ui/button";
import { PlusIcon } from "lucide-react";
import { DataSourceItemAddField } from "./data-source-item-detail-add-field";
import { DataSourceItemEditField } from "./data-source-item-detail-edit-field";
import { useDataSource } from "./provider";
import { generateId } from "@repo/ui/lib/generate-id";
import { DataSourceItemDetailsList } from "./data-source-item-details-list";

const EMPTY_RECORDS: any[] = [];
const EMPTY_SCHEMA: DataSourceSchema = {};

export const DataSourceItemDetails: FC<{
  dataSourceId: DataSource["id"];
}> = ({ dataSourceId }) => {
  const editor = useEditor();
  const { addRecord } = useDataSource();
  const [dataSource, setDataSource] = useState<DataSource | null>(null);

  useEffect(() => {
    if (!editor || !dataSourceId) return;

    const DataSources = editor.DataSources;
    const ds = DataSources.get(dataSourceId as string) || null;
    setDataSource(ds);

    const handleDataUpdate = (arg: any) => {
      const event = arg.event as string;
      if (event === "change") {
        const ds = arg.model as DataSource;
        setDataSource(ds);
      }
    };

    editor.on(`data`, handleDataUpdate);
    return () => {
      editor.off(`data`, handleDataUpdate);
    };
  }, [editor, dataSourceId]);

  const handleTitleChange = (value: string) => {
    dataSource?.set(
      "id",
      slugify(value, {
        lower: true,
        trim: true,
      }),
    );
    dataSource?.set("label", value);
  };

  const handleAddRecord = () => {
    addRecord(dataSourceId as string, {
      id: generateId(),
    });
  };

  return (
    <div className="h-full w-full bg-white pointer-events-auto">
      <div className="px-1 py-2">
        <div className="flex items-center">
          <div className="grow">
            <div className="flex items-center">
              <InlineEdit
                size={"lg"}
                value={(dataSource?.get("label") as string) || ""}
                onChangeValue={handleTitleChange}
                className="px-1 text-semibold w-auto"
              />
              <div className="px-1 text-xs font-mono text-muted-foreground">
                {dataSource?.get("id") as string}
              </div>
            </div>
            <div className="px-1 text-sm text-muted-foreground">
              {dataSource?.getRecords().length} records
            </div>
          </div>
          <div className="shrink-0 px-2">
            <Button variant={"outline"} onClick={() => handleAddRecord()}>
              <PlusIcon /> Add record
            </Button>
          </div>
        </div>
      </div>
      <Separator />
      <DataSourceItemDetailsList dataSourceId={dataSource?.get("id") || dataSourceId} />
    </div>
  );
};
