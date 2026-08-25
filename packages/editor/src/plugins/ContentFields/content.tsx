"use client";

import { FC, useCallback, useEffect, useState } from "react";
import { WithEditor } from "@grapesjs/react";
import { ScrollArea } from "@repo/ui/components/ui/scroll-area";
import { Button } from "@repo/ui/components/ui/button";
import { Toggle } from "@repo/ui/components/ui/toggle";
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
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@repo/ui/components/ui/dropdown-menu";
import {
  Tabs,
  TabsList,
  TabsTrigger,
} from "@repo/ui/components/ui/tabs";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@repo/ui/components/ui/sheet";
import {
  ClipboardListIcon,
  EyeIcon,
  FlaskConicalIcon,
  FolderTreeIcon,
  ListIcon,
  PlusIcon,
  SparklesIcon,
} from "lucide-react";
import { ContentFieldDef, UNGROUPED_CONTENT_GROUP } from "../../content-fields";
import {
  presetFieldsFrom,
  type ContentFieldPresetDoc,
} from "../../content-fields/presets";
import { ContentFieldsProvider, useContentFields } from "./provider";
import { ContentFieldDialog } from "./field-dialog";
import { ContentGroupDialog } from "./group-dialog";
import { ContentFieldList } from "./field-list";
import { SampleContentPanel } from "./sample-content";
import { useLocalStorage } from "../../hooks/use-local-storage";
import type { ContentFieldsPluginOptions } from "./index";

export const ContentFieldsPluginContent: FC<ContentFieldsPluginOptions> = ({
  category,
  loadPresets,
  renderFormPreview,
}) => (
  <WithEditor>
    <ContentFieldsProvider>
      <ContentFieldsPanel
        category={category}
        loadPresets={loadPresets}
        renderFormPreview={renderFormPreview}
      />
    </ContentFieldsProvider>
  </WithEditor>
);

/**
 * **Fields** arranges the contract — which fields exist, in what order.
 * **Sample** fills it in, and because a sample value *is* the field's stored
 * default, doing so is also what makes a customer's copy start out complete.
 */
type Mode = "fields" | "sample";

const ContentFieldsPanel: FC<ContentFieldsPluginOptions> = ({
  category,
  loadPresets,
  renderFormPreview,
}) => {
  const {
    fields,
    names,
    layout,
    upsert,
    addMany,
    remove,
    reorder,
    renameGroup,
    setGroupMeta,
  } = useContentFields();
  const [editing, setEditing] = useState<ContentFieldDef | undefined>();
  const [isOpen, setIsOpen] = useState(false);
  /** The section dialog's subject: unset = closed, `null` = ungrouped bucket. */
  const [editingGroup, setEditingGroup] = useState<string | null>();
  const [previewOpen, setPreviewOpen] = useState(false);
  const [mode, setMode] = useState<Mode>("fields");
  const [presets, setPresets] = useState<ContentFieldPresetDoc[] | null>(null);
  /**
   * Grouped or flat, in `localStorage` for the same reason the canvas width is
   * (see `components/Editor/components/Canvas`): it is how *this* designer wants
   * to look at the list, not a fact about the template. Saved into project data
   * it would show up as a diff on every open and two designers would overwrite
   * each other's view.
   */
  const [grouped, setGrouped] = useLocalStorage(
    "undangon.editor.contentFields.grouped",
    false,
  );

  /**
   * Fetched once and cached, never re-fetched on the panel re-rendering: presets
   * are platform data an admin changes rarely, and the panel re-renders on every
   * `data` event the editor emits.
   */
  useEffect(() => {
    if (!loadPresets) return;
    let live = true;
    // A preset list that fails to load is not worth surfacing — the panel still
    // authors fields perfectly well without it, and an error toast over a
    // convenience would be noise. It stays `[]` and the menu stays hidden.
    loadPresets()
      .then((docs) => live && setPresets(docs))
      .catch(() => live && setPresets([]));
    return () => {
      live = false;
    };
  }, [loadPresets]);

  /** This template's own category first — it is the one they almost always want. */
  const ordered = [...(presets ?? [])].sort((a, b) =>
    a.category === category ? -1 : b.category === category ? 1 : 0,
  );
  const own = ordered.find((preset) => preset.category === category);

  const applyPreset = useCallback(
    (preset: ContentFieldPresetDoc) => {
      addMany(presetFieldsFrom(preset));
    },
    [addMany],
  );

  const openCreate = () => {
    setEditing(undefined);
    setIsOpen(true);
  };

  const openEdit = (field: ContentFieldDef) => {
    setEditing(field);
    setIsOpen(true);
  };

  /** The name the dialog shows and `__layout` keys on — the bucket included. */
  const groupDisplayName = (group: string | null) =>
    group ?? UNGROUPED_CONTENT_GROUP;

  const submitGroup = (name: string, description: string) => {
    if (editingGroup === undefined) return;
    const current = groupDisplayName(editingGroup);
    if (name !== current) {
      // Rename carries the description in the same commit — one undo step.
      renameGroup(editingGroup, name, { description: description || undefined });
    } else {
      setGroupMeta(current, { description: description || undefined });
    }
  };

  const toggleSpan = (field: ContentFieldDef) => {
    // The WHOLE definition, span flipped — `upsert` replaces the schema entry,
    // so anything not passed here is destroyed (the ADR 0010 trap).
    const { span: _current, ...rest } = field;
    upsert(field.span === "half" ? rest : { ...rest, span: "half" });
  };

  return (
    <div className="flex flex-col h-full">
      <h2 className="h-11 border-b text-sm flex items-center px-2 shrink-0">
        <ClipboardListIcon className="size-4 mr-1" />
        Content Fields
        {mode === "fields" && (
          <>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={openCreate}
              title="Add content field"
            >
              <PlusIcon />
            </Button>
            {ordered.length > 0 && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    title="Add the default fields for an event type"
                  >
                    <SparklesIcon />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start">
                  <DropdownMenuLabel className="text-xs font-normal">
                    Adds any field you have not already got. Nothing is
                    overwritten.
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  {ordered.map((preset) => (
                    <DropdownMenuItem
                      key={preset.category}
                      onClick={() => applyPreset(preset)}
                    >
                      <span>{preset.label || preset.category}</span>
                      {preset.category === category && (
                        <span className="text-muted-foreground ml-auto pl-2 text-xs">
                          this template
                        </span>
                      )}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
            {/* A view control, not an authoring action — hence the far side. */}
            <Toggle
              size="sm"
              className="ml-auto"
              pressed={grouped}
              onPressedChange={setGrouped}
              aria-label="Group by section"
              title={
                grouped
                  ? "Grouped by section — drag between headings to move a field"
                  : "Group by section"
              }
            >
              <FolderTreeIcon />
            </Toggle>
            {renderFormPreview && fields.length > 0 && (
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => setPreviewOpen(true)}
                title="Preview the customer's form"
              >
                <EyeIcon />
              </Button>
            )}
          </>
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
            {own ? (
              <div className="flex flex-col items-center gap-2">
                <Button size="sm" onClick={() => applyPreset(own)}>
                  <SparklesIcon />
                  Start with the {own.label || own.category} fields
                </Button>
                <Button size="sm" variant="ghost" onClick={openCreate}>
                  <PlusIcon />
                  Add field
                </Button>
              </div>
            ) : (
              <Button size="sm" onClick={openCreate}>
                <PlusIcon />
                Add field
              </Button>
            )}
          </Empty>
        ) : (
          <ContentFieldList
            fields={fields}
            grouped={grouped}
            onEdit={openEdit}
            onRemove={remove}
            onReorder={reorder}
            onEditGroup={setEditingGroup}
            onToggleSpan={toggleSpan}
          />
        )}
      </ScrollArea>

      <ContentFieldDialog
        open={isOpen}
        onOpenChange={setIsOpen}
        field={editing}
        takenNames={names}
        onSubmit={upsert}
      />

      {renderFormPreview && (
        <Sheet open={previewOpen} onOpenChange={setPreviewOpen}>
          <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-xl">
            <SheetHeader>
              <SheetTitle>The customer&apos;s form</SheetTitle>
              <SheetDescription>
                Rendered by the same component customers use, from the live
                field list — this is a preview, customers save on their own copy.
              </SheetDescription>
            </SheetHeader>
            {/* Injected from apps/web, and keyed so reopening re-seeds from the
                current fields rather than resuming a stale preview form. */}
            <div className="px-4 pb-8">
              {previewOpen && renderFormPreview(fields, layout)}
            </div>
          </SheetContent>
        </Sheet>
      )}

      <ContentGroupDialog
        open={editingGroup !== undefined}
        onOpenChange={(open) => {
          if (!open) setEditingGroup(undefined);
        }}
        group={editingGroup ?? null}
        description={
          editingGroup === undefined
            ? ""
            : (layout.groups[groupDisplayName(editingGroup)]?.description ?? "")
        }
        groupNames={[
          ...new Set(fields.map((f) => f.group).filter((g): g is string => !!g)),
        ]}
        onSubmit={submitGroup}
      />
    </div>
  );
};
