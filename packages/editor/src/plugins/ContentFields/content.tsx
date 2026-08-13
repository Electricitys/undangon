"use client";

import { FC, useState } from "react";
import { WithEditor } from "@grapesjs/react";
import { ScrollArea } from "@repo/ui/components/ui/scroll-area";
import { Button } from "@repo/ui/components/ui/button";
import { Item, ItemActions, ItemContent } from "@repo/ui/components/ui/item";
import { Separator } from "@repo/ui/components/ui/separator";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@repo/ui/components/ui/empty";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@repo/ui/components/ui/dropdown-menu";
import {
  Tabs,
  TabsList,
  TabsTrigger,
} from "@repo/ui/components/ui/tabs";
import {
  ChevronDownIcon,
  ChevronUpIcon,
  ClipboardListIcon,
  FlaskConicalIcon,
  ListIcon,
  MoreHorizontalIcon,
  PencilIcon,
  PlusIcon,
  TrashIcon,
} from "lucide-react";
import { ContentFieldDef, contentFieldPath } from "../../content-fields";
import { ContentFieldsProvider, useContentFields } from "./provider";
import { ContentFieldDialog } from "./field-dialog";
import { SampleContentPanel } from "./sample-content";

export const ContentFieldsPluginContent = () => (
  <WithEditor>
    <ContentFieldsProvider>
      <ContentFieldsPanel />
    </ContentFieldsProvider>
  </WithEditor>
);

/**
 * **Fields** arranges the contract — which fields exist, in what order.
 * **Sample** fills it in, and because a sample value *is* the field's stored
 * default, doing so is also what makes a customer's copy start out complete.
 */
type Mode = "fields" | "sample";

const ContentFieldsPanel: FC = () => {
  const { fields, names, upsert, remove, move } = useContentFields();
  const [editing, setEditing] = useState<ContentFieldDef | undefined>();
  const [isOpen, setIsOpen] = useState(false);
  const [mode, setMode] = useState<Mode>("fields");

  const openCreate = () => {
    setEditing(undefined);
    setIsOpen(true);
  };

  const openEdit = (field: ContentFieldDef) => {
    setEditing(field);
    setIsOpen(true);
  };

  return (
    <div className="flex flex-col h-full">
      <h2 className="h-11 border-b text-sm flex items-center px-2 shrink-0">
        <ClipboardListIcon className="size-4 mr-1" />
        Content Fields
        {mode === "fields" && (
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={openCreate}
            title="Add content field"
          >
            <PlusIcon />
          </Button>
        )}
      </h2>

      {/* Segmented control, matching the two existing uses in the editor
          (`StyleManager/fields/field-radio.tsx`, `SelectorManager`): a `Tabs` with
          a full-width `TabsList` and no `TabsContent`, driven by external state. */}
      <div className="border-b p-2 shrink-0">
        <Tabs value={mode} onValueChange={(next) => setMode(next as Mode)}>
          <TabsList className="w-full">
            <TabsTrigger value="fields">
              <ListIcon />
              Fields
            </TabsTrigger>
            <TabsTrigger value="sample">
              <FlaskConicalIcon />
              Sample
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      <ScrollArea className="grow h-px">
        {mode === "sample" ? (
          <SampleContentPanel />
        ) : fields.length === 0 ? (
          <Empty className="p-4">
            <EmptyHeader>
              <EmptyTitle className="text-sm">No content fields yet</EmptyTitle>
              <EmptyDescription className="text-xs">
                Add a field for each thing the customer should fill in — names,
                photos, the date. Then bind an element to it from the
                element&apos;s Settings tab.
              </EmptyDescription>
            </EmptyHeader>
            <Button size="sm" onClick={openCreate}>
              <PlusIcon />
              Add field
            </Button>
          </Empty>
        ) : (
          fields.map((field, index) => (
            <div key={field.name}>
              <Item className="p-1 gap-2">
                <ItemContent className="min-w-0">
                  <div className="flex items-baseline gap-1 min-w-0">
                    <span className="truncate text-sm">{field.label}</span>
                    {field.required && (
                      <span className="text-destructive text-xs" title="Required">
                        *
                      </span>
                    )}
                  </div>
                  <div className="font-mono text-muted-foreground text-xs truncate">
                    {contentFieldPath(field.name)}
                  </div>
                  <div className="text-muted-foreground text-xs">
                    {field.control}
                    {field.control === "repeater" &&
                      ` · ${field.fields?.length ?? 0} ${
                        field.fields?.length === 1 ? "column" : "columns"
                      }`}
                    {field.group ? ` · ${field.group}` : ""}
                  </div>
                </ItemContent>
                <ItemActions>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    disabled={index === 0}
                    onClick={() => move(field.name, -1)}
                    title="Move up"
                  >
                    <ChevronUpIcon />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    disabled={index === fields.length - 1}
                    onClick={() => move(field.name, 1)}
                    title="Move down"
                  >
                    <ChevronDownIcon />
                  </Button>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon-sm">
                        <MoreHorizontalIcon className="size-5" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent>
                      <DropdownMenuItem onClick={() => openEdit(field)}>
                        <PencilIcon />
                        <span>Edit</span>
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        variant="destructive"
                        onClick={() => remove(field.name)}
                      >
                        <TrashIcon />
                        <span>Delete</span>
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </ItemActions>
              </Item>
              <Separator />
            </div>
          ))
        )}
      </ScrollArea>

      <ContentFieldDialog
        open={isOpen}
        onOpenChange={setIsOpen}
        field={editing}
        takenNames={names}
        onSubmit={upsert}
      />
    </div>
  );
};
