"use client";

import { Fragment, MouseEvent, MouseEventHandler, useState } from "react";
import { useDataSource } from "./provider";
import { generateId } from "@repo/ui/lib/generate-id";
import { DataSource } from "grapesjs";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemHeader,
  ItemMedia,
} from "@repo/ui/components/ui/item";
import {
  InputGroup,
  InputGroupInput,
} from "@repo/ui/components/ui/input-group";
import { Separator } from "@repo/ui/components/ui/separator";
import {
  ChevronRightIcon,
  CopyIcon,
  EllipseIcon,
  MoreHorizontalIcon,
  PencilIcon,
  PlusIcon,
  Trash2Icon,
  TrashIcon,
} from "lucide-react";
import { Button } from "@repo/ui/components/ui/button";
import { EditorOverlayPortal } from "@repo/editor/components/Editor/components/Layout/editor-overlay-portal";
import { DataSourceItemDetails } from "./data-source-item-details";
import { InlineEdit } from "@repo/ui/components/ui/inline-edit";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@repo/ui/components/ui/dropdown-menu";

export const DataSourceItems = () => {
  const { resources, remove, addRecord } = useDataSource();
  const [selected, setSelected] = useState<DataSource["id"] | null>(null);

  console.log("UPDATED DATASOURCE ITEMS");

  const handleRemove = (
    event: MouseEvent,
    id: string | number,
  ) => {
    event.stopPropagation();
    event.preventDefault();
    remove(id);
    setSelected(null);
  };

  const handleSelect = (item: DataSource) => {
    if (item.id === selected) {
      setSelected(null);
    } else {
      setSelected(null);
      setSelected(item.id);
    }
  };

  return (
    <div>
      {resources.map((item) => {
        return (
          <Fragment key={item.id}>
            <Item
              className="p-1 gap-2"
              onClick={() => handleSelect(item)}
              asChild
              variant={item.id === selected ? "muted" : "default"}
            >
              <a>
                <ItemContent className="shrink-0 flex flex-row gap-1 items-center">
                  <div className="px-1">{item.get("label") as string || item.id}</div>
                  <div className="font-mono text-muted-foreground text-xs">{item.id}</div>
                </ItemContent>
                <ItemActions>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant={"ghost"} size={"icon-sm"}>
                        <MoreHorizontalIcon className="size-5" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent>
                      <DropdownMenuItem>
                        <PencilIcon />
                        <span>Rename</span>
                      </DropdownMenuItem>
                      <DropdownMenuItem>
                        <CopyIcon />
                        <span>Clone</span>
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        variant="destructive"
                        onClick={(e) => handleRemove(e, item.id)}
                      >
                        <TrashIcon />
                        <span>Delete</span>
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </ItemActions>
              </a>
            </Item>
            <Separator />
          </Fragment>
        );
      })}
      {selected && (
        <EditorOverlayPortal>
          <DataSourceItemDetails dataSourceId={selected} />
        </EditorOverlayPortal>
      )}
      {/*{selected &&
        <DataSourceItemDetails dataSourceId={selected} />}*/}
    </div>
  );
};
