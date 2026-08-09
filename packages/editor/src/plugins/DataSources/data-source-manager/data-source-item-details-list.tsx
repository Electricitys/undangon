"use client";

import { useEditor } from "@grapesjs/react";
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
import { DataRecord, DataSource, DataSourceSchema } from "grapesjs";
import { FC, useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "@repo/ui/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@repo/ui/components/ui/dropdown-menu";
import { MoreHorizontalIcon, PencilIcon, PlusIcon, TrashIcon } from "lucide-react";
import {
  contentFieldControl,
  inferContentFieldControl,
} from "../../../content-fields";
import { isReservedDataSource } from "../../../data-sources/reserved";
import { DataRecordField } from "./data-record-field";
import {
  DataSourceItemFieldDialog,
  FieldDraft,
} from "./data-source-item-field-dialog";
import { useDataSource } from "./provider";

const EMPTY_RECORDS: any[] = [];
const EMPTY_SCHEMA: DataSourceSchema = {};

/** `id` is the record key, not an editable field. */
const isEditableField = (key: string) => key !== "id" && key !== "__p";

export const DataSourceItemDetailsList: FC<{
  dataSourceId: DataSource["id"];
}> = ({ dataSourceId }) => {
  const editor = useEditor();
  const { removeRecord } = useDataSource();
  const [schema, setSchema] = useState<DataSourceSchema>(EMPTY_SCHEMA);
  const [records, setRecords] = useState<any[]>(EMPTY_RECORDS);
  const [editing, setEditing] = useState<
    { name: string; schema: Record<string, unknown> } | undefined
  >();
  const [isDialogOpen, setIsDialogOpen] = useState(false);

  const isReserved = isReservedDataSource(dataSourceId);

  const source = useCallback(
    () => editor?.DataSources.get(dataSourceId as string) ?? null,
    [editor, dataSourceId],
  );

  /**
   * Whole-object `set`, not `upSchema`. `upSchema` is an `Object.assign` merge,
   * so it cannot express a field deletion or a rename.
   */
  const commitSchema = useCallback(
    (next: Record<string, unknown>) => {
      const ds = source();
      if (!ds) return;
      ds.set("schema", next as never);
      ds.trigger("data");
      setSchema(next as DataSourceSchema);
    },
    [source],
  );

  const rawSchema = useCallback((): Record<string, unknown> => {
    const current = source()?.get("schema");
    return current && typeof current === "object" ? { ...(current as object) } : {};
  }, [source]);

  const handleSubmitField = useCallback(
    (draft: FieldDraft) => {
      const next = rawSchema();
      const previous = (next[draft.name] ?? {}) as Record<string, unknown>;

      // Merge over the existing entry rather than replacing it. The old edit
      // handler wrote `{ type }` and nothing else, which silently destroyed every
      // other key — including the content-field metadata (group, required,
      // helpText, default, order) that the Content Fields panel authors.
      next[draft.name] = {
        ...previous,
        type: draft.type,
        control: draft.control,
        ...(draft.label !== undefined && { label: draft.label }),
        ...(draft.placeholder !== undefined && { placeholder: draft.placeholder }),
        ...(draft.options !== undefined && { options: draft.options }),
      };
      commitSchema(next);
    },
    [commitSchema, rawSchema],
  );

  const handleRemoveField = useCallback(
    (name: string) => {
      const { [name]: _dropped, ...rest } = rawSchema();
      commitSchema(rest);
    },
    [commitSchema, rawSchema],
  );

  const openCreate = () => {
    setEditing(undefined);
    setIsDialogOpen(true);
  };

  const openEdit = (name: string, fieldSchema: Record<string, unknown>) => {
    setEditing({ name, schema: fieldSchema });
    setIsDialogOpen(true);
  };

  const columns = useMemo<ColumnDef<DataRecord>[]>(() => {
    const fieldColumns = Object.keys(schema).map((key): ColumnDef<DataRecord> => {
      const fieldSchema = (schema[key] ?? {}) as Record<string, unknown>;
      const label = (fieldSchema.label as string) || key;
      const control = contentFieldControl(inferContentFieldControl(fieldSchema));

      return {
        accessorKey: key,
        id: key,
        header: () => (
          <div className="flex gap-2 items-center">
            <div>{label}</div>
            <div className="text-xs text-muted-foreground font-mono grow">
              {/* Show the control, which is what actually drives the editor,
                  rather than the storage primitive the header used to print. */}
              {control.value}
            </div>
            {isEditableField(key) && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon-sm">
                    <MoreHorizontalIcon className="size-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent>
                  <DropdownMenuItem onClick={() => openEdit(key, fieldSchema)}>
                    <PencilIcon />
                    <span>Edit field</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    variant="destructive"
                    onClick={() => handleRemoveField(key)}
                  >
                    <TrashIcon />
                    <span>Delete field</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        ),
        cell: (info) => {
          if (!isEditableField(key)) {
            return (
              <div className="text-muted-foreground font-mono text-xs">
                {String(info.getValue() ?? "")}
              </div>
            );
          }

          return (
            <DataRecordField
              recordId={info.row.original.id as string}
              sourceId={dataSourceId as string}
              schema={fieldSchema}
              name={key}
            />
          );
        },
      };
    });

    return [
      ...fieldColumns,
      {
        accessorKey: "add-field",
        id: "add-field",
        header: () => (
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={openCreate}
            title="Add field"
          >
            <PlusIcon />
          </Button>
        ),
        // Row actions live in this column so every record can be removed —
        // previously there was no way to delete a record at all. The reserved
        // content source is exempt: its single `values` record is what every
        // `content.values.*` path resolves through.
        cell: (info) =>
          isReserved ? null : (
            <Button
              variant="ghost"
              size="icon-sm"
              title="Delete record"
              onClick={() =>
                removeRecord(
                  dataSourceId as string,
                  info.row.original.id as string,
                )
              }
            >
              <TrashIcon className="size-4" />
            </Button>
          ),
      },
    ];
  }, [schema, dataSourceId, handleRemoveField, removeRecord, isReserved]);

  const table = useReactTable({
    data: records,
    columns,
    getCoreRowModel: getCoreRowModel(),
  });

  useEffect(() => {
    if (!editor || !dataSourceId) return;

    const refresh = () => {
      const ds = editor.DataSources.get(dataSourceId as string);
      if (!ds) return;
      setSchema((ds.get("schema") as DataSourceSchema) || EMPTY_SCHEMA);
      const raw = ds.getRecords?.() ?? [];
      setRecords(
        raw.map((item) =>
          typeof item.toJSON === "function" ? item.toJSON() : item,
        ),
      );
    };

    // `data:change` is not a GrapesJS event — the previous listener never fired,
    // so this table populated once on mount and then never reflected an added
    // record, an edited field, or an undo. These are the real event names.
    const events = "data data:add data:remove data:update data:path";
    editor.on(events, refresh);
    refresh();
    return () => {
      editor.off(events, refresh);
    };
  }, [editor, dataSourceId]);

  return (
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
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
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

      <DataSourceItemFieldDialog
        open={isDialogOpen}
        onOpenChange={setIsDialogOpen}
        existing={editing}
        takenNames={Object.keys(schema)}
        onSubmit={handleSubmitField}
      />
    </div>
  );
};
