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

const EMPTY_RECORDS: any[] = [];
const EMPTY_SCHEMA: DataSourceSchema = {};

export const DataSourceItemDetails: FC<{
  dataSourceId: DataSource["id"];
}> = ({ dataSourceId }) => {
  const editor = useEditor();
  const { addRecord } = useDataSource();
  const [dataSource, setDataSource] = useState<DataSource | null>(null);
  const [schema, setSchema] = useState<DataSourceSchema>(EMPTY_SCHEMA);
  const [records, setRecords] = useState<any[]>(EMPTY_RECORDS);

  const handleUpdateSchema = (updatedSchema: DataSourceSchema) => {
    if (!editor || !dataSourceId) return;
    const DataSources = editor.DataSources;

    const ds = DataSources.get(dataSourceId as string) || null;
    ds.upSchema(updatedSchema);
    setSchema(updatedSchema);
  };

  const handleUpdateField = (fieldName: string, fieldType: string) => {
    handleUpdateSchema({
      ...schema,
      [fieldName]: { type: fieldType } as DataFieldSchemas,
    });
  };

  const columns = useMemo<ColumnDef<DataRecord>[]>(() => {
    const result = Object.keys(schema).map((key): ColumnDef<DataRecord> => {
      const fieldMeta = (schema[key] || {}) as Record<string, string>;
      const fieldLabel = "label" in fieldMeta ? fieldMeta.label : key;
      const fieldType = "type" in fieldMeta ? fieldMeta.type : "string";

      return {
        accessorKey: key,
        id: key,
        header: () => {
          return (
            <div className="flex gap-2 items-center">
              <div>{fieldLabel || key}</div>
              <div className="text-xs text-muted-foreground font-mono grow">
                {fieldType}
              </div>
              {key !== "id" && (
                <div>
                  <DataSourceItemEditField
                    name={key}
                    type={fieldType}
                    onSubmit={({ name, type }) => handleUpdateField(name, type)}
                  />
                </div>
              )}
            </div>
          );
        },
        cell: (info) => {
          const value = info.getValue();

          if (key === "id") {
            return (
              <div className="text-muted-foreground font-mono">
                {String(value)}
              </div>
            );
          }

          return (
            <DataRecordField
              recordId={info.row.original.id as string}
              sourceId={dataSourceId as string}
              type={fieldType}
              name={key}
            />
          );
        },
      };
    });
    return [
      ...result,
      {
        accessorKey: "preview",
        id: "preview",
        header: "Preview",
        cell: () => {
          return (
            <Button size={"sm"} variant={"outline"}>
              Preview
            </Button>
          );
        },
      },
      {
        accessorKey: "add-field",
        id: "add-field",
        header: () => (
          <DataSourceItemAddField
            onSubmit={({ name, type }) => handleUpdateField(name, type)}
          />
        ),
        cell: () => {
          return null;
        },
      },
    ];
  }, [schema]);

  const table = useReactTable({
    data: records,
    columns,
    getCoreRowModel: getCoreRowModel(),
  });

  useEffect(() => {
    if (!editor || !dataSourceId) return;

    const DataSources = editor.DataSources;
    const ds = DataSources.get(dataSourceId as string) || null;
    const handleDataUpdate = () => {
      console.log("CALLED");
      if (ds) {
        setDataSource(ds);
        setSchema(ds.get("schema") || EMPTY_SCHEMA);

        const rawRecords = ds.getRecords ? ds.getRecords() : [];
        const formattedRecords = Array.isArray(rawRecords)
          ? rawRecords.map((item) =>
              typeof item.toJSON === "function" ? item.toJSON() : item,
            )
          : EMPTY_RECORDS;

        setRecords(formattedRecords);
      }
    };

    editor.on(`data`, handleDataUpdate);
    handleDataUpdate();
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
              {records.length} records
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
      <div className="overflow-auto">
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((group) => (
              <TableRow key={group.id}>
                {group.headers.map((header) => (
                  <TableHead key={header.id}>
                    {header.isPlaceholder
                      ? null
                      : flexRender(
                          header.column.columnDef.header,
                          header.getContext(),
                        )}
                  </TableHead>
                ))}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {table.getRowModel().rows.length > 0 ? (
              table.getRowModel().rows.map((row) => (
                <TableRow
                  key={row.id}
                  data-state={row.getIsSelected() && "selected"}
                >
                  {row.getVisibleCells().map((cell) => (
                    <TableCell key={cell.id}>
                      {flexRender(
                        cell.column.columnDef.cell,
                        cell.getContext(),
                      )}
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell
                  colSpan={columns.length || 1}
                  className="h-24 text-center"
                >
                  No records.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
};
