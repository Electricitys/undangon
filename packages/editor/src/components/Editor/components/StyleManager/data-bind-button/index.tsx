import { Button } from "@repo/ui/components/ui/button";
import { DatabaseIcon } from "lucide-react";
import { useEditor } from "@grapesjs/react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuPortal,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@repo/ui/components/ui/dropdown-menu";
import { useEffect, useState } from "react";
import { DataRecordProps, DataSource } from "grapesjs";

interface DataBindingButtonProps {
  isDataBound: boolean;
  onBind: (dsId: string, recordId: string, propName: string) => void;
}

export default function DataBindingButton({
  isDataBound,
  onBind,
}: DataBindingButtonProps) {
  const editor = useEditor();
  const { DataSources } = editor;
  const [dataSources, setDataSources] =
    useState<DataSource<DataRecordProps>[]>();

  useEffect(() => {
    if (!editor) return;
    const onData = () => {
      setDataSources(DataSources.getAll());
    };
    editor.on("data", onData);
    onData();
    return () => {
      editor.off("data", onData);
    };
  }, [editor]);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant={isDataBound ? "default" : "ghost"}
          size={"icon-xs"}
          title="Bind to Data Source"
        >
          <DatabaseIcon size={14} />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {dataSources?.length === 0 ? (
          <DropdownMenuItem disabled>
            No Data Sources Available
          </DropdownMenuItem>
        ) : (
          dataSources?.map((ds) => (
            <DropdownMenuSub key={ds.id}>
              <DropdownMenuSubTrigger>{ds.id}</DropdownMenuSubTrigger>
              <DropdownMenuPortal>
                <DropdownMenuSubContent>
                  {ds.getRecords().map((record) => {
                    const recordProps = record.attributes || {};
                    const availableKeys = Object.keys(recordProps).filter(
                      (k) => !["id", "__p"].includes(k),
                    );

                    return (
                      <DropdownMenuSub key={record.id}>
                        <DropdownMenuSubTrigger>
                          {record.id}
                        </DropdownMenuSubTrigger>
                        <DropdownMenuPortal>
                          <DropdownMenuSubContent>
                            {availableKeys.map((key) => (
                              <DropdownMenuItem
                                key={key}
                                onClick={() =>
                                  onBind(
                                    ds.id as string,
                                    record.id as string,
                                    key,
                                  )
                                }
                              >
                                {key}
                              </DropdownMenuItem>
                            ))}
                          </DropdownMenuSubContent>
                        </DropdownMenuPortal>
                      </DropdownMenuSub>
                    );
                  })}
                </DropdownMenuSubContent>
              </DropdownMenuPortal>
            </DropdownMenuSub>
          ))
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
