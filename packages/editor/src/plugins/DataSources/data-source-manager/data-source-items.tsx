"use client";

import { Fragment, MouseEvent, useState } from "react";
import { useDataSource } from "./provider";
import { DataSource } from "grapesjs";
import { Item, ItemActions, ItemContent } from "@repo/ui/components/ui/item";
import { Separator } from "@repo/ui/components/ui/separator";
import { CopyIcon, LockIcon, MoreHorizontalIcon, TrashIcon } from "lucide-react";
import { Button } from "@repo/ui/components/ui/button";
import { EditorOverlayPortal } from "@repo/editor/components/Editor/components/Layout/editor-overlay-portal";
import { generateId } from "@repo/ui/lib/generate-id";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@repo/ui/components/ui/dropdown-menu";
import { isReservedDataSource } from "../../../data-sources/reserved";
import { DataSourceItemDetails } from "./data-source-item-details";

export const DataSourceItems = () => {
  const { resources, remove, add } = useDataSource();
  const [selected, setSelected] = useState<DataSource["id"] | null>(null);

  const handleRemove = (event: MouseEvent, id: string | number) => {
    event.stopPropagation();
    event.preventDefault();
    remove(id);
    setSelected(null);
  };

  /**
   * Clone was a no-op menu item. Copies the schema and records under a fresh id;
   * record ids are regenerated so the two sources cannot alias each other.
   */
  const handleClone = (event: MouseEvent, item: DataSource) => {
    event.stopPropagation();
    event.preventDefault();
    const id = generateId();
    add(
      id,
      item.getRecords().map((record) => ({
        ...record.toJSON(),
        id: generateId(),
      })),
      {
        label: `${(item.get("label") as string) || item.id} copy`,
        schema: item.get("schema") || {},
      },
    );
  };

  const handleSelect = (item: DataSource) => {
    setSelected(item.id === selected ? null : item.id);
  };

  return (
    <div>
      {resources.map((item) => {
        // A reserved source's id is baked into every `<id>.values.*` binding on
        // the canvas: `content` carries the designer's authored field list, and
        // `guest` is dictated by the guests table. Deleting or renaming either
        // (rename rewrites the id) would orphan all of them, so both are
        // read-only here — `content` is managed from the Content Fields panel,
        // and `guest` is not managed at all.
        const isReserved = isReservedDataSource(item.id);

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
                  <div className="px-1">
                    {(item.get("label") as string) || item.id}
                  </div>
                  <div className="font-mono text-muted-foreground text-xs">
                    {item.id}
                  </div>
                </ItemContent>
                <ItemActions>
                  {isReserved ? (
                    <span
                      className="text-muted-foreground px-2"
                      title="Managed from the Content Fields panel"
                    >
                      <LockIcon className="size-3.5" />
                    </span>
                  ) : (
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant={"ghost"} size={"icon-sm"}>
                          <MoreHorizontalIcon className="size-5" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent>
                        {/* Rename lives in the detail view's inline-edit title;
                            a second entry point here was a dead stub. */}
                        <DropdownMenuItem onClick={(e) => handleClone(e, item)}>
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
                  )}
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
    </div>
  );
};
