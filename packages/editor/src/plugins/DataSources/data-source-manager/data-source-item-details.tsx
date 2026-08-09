"use client";

import { useEditor } from "@grapesjs/react";
import { InlineEdit } from "@repo/ui/components/ui/inline-edit";
import { Separator } from "@repo/ui/components/ui/separator";
import { DataSource } from "grapesjs";
import { FC, useEffect, useState } from "react";
import { Button } from "@repo/ui/components/ui/button";
import { PlusIcon } from "lucide-react";
import { useDataSource } from "./provider";
import { generateId } from "@repo/ui/lib/generate-id";
import { isReservedDataSource } from "../../../data-sources/reserved";
import { DataSourceItemDetailsList } from "./data-source-item-details-list";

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

  const isReserved = isReservedDataSource(dataSourceId);

  /**
   * Renames the *label* only.
   *
   * This used to also rewrite the source's `id` (slugified from the label), which
   * silently orphaned every `<id>.<record>.<field>` binding already placed on the
   * canvas — a rename made bound text and images render empty with no warning.
   * The id is the source's identity and stays fixed after creation.
   */
  const handleTitleChange = (value: string) => {
    dataSource?.set("label", value);
    dataSource?.trigger("data");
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
              {isReserved ? (
                <div className="px-2 text-semibold">
                  {(dataSource?.get("label") as string) || "Content"}
                </div>
              ) : (
                <InlineEdit
                  size={"lg"}
                  value={(dataSource?.get("label") as string) || ""}
                  onChangeValue={handleTitleChange}
                  className="px-1 text-semibold w-auto"
                />
              )}
              <div className="px-1 text-xs font-mono text-muted-foreground">
                {dataSource?.get("id") as string}
              </div>
            </div>
            <div className="px-1 text-sm text-muted-foreground">
              {dataSource?.getRecords().length} records
              {isReserved &&
                " · reserved for content fields — edit them in the Content Fields panel"}
            </div>
          </div>
          <div className="shrink-0 px-2">
            {/* The reserved source holds exactly one record (`values`), which the
                binding paths depend on; extra records would never resolve. */}
            {!isReserved && (
              <Button variant={"outline"} onClick={() => handleAddRecord()}>
                <PlusIcon /> Add record
              </Button>
            )}
          </div>
        </div>
      </div>
      <Separator />
      <DataSourceItemDetailsList dataSourceId={dataSource?.get("id") || dataSourceId} />
    </div>
  );
};
