"use client";

import { FC, useState, type DragEvent } from "react";
import { Item, ItemActions, ItemContent } from "@repo/ui/components/ui/item";
import { Separator } from "@repo/ui/components/ui/separator";
import {
  ChevronDownIcon,
  ChevronUpIcon,
  Columns2Icon,
  GripVerticalIcon,
  PencilIcon,
  TrashIcon,
} from "lucide-react";
import { cn } from "@repo/ui/lib/utils";
import {
  ContentFieldDef,
  contentFieldPath,
  groupContentFields,
  spanOf,
} from "../../content-fields";
import {
  moveGroup,
  placeField,
  placementsOf,
  stepField,
  type FieldPlacement,
} from "./reorder";
import { RowAction, RowActionsMenu, RowContextMenu } from "./field-menu";

type Section = { name: string | null; fields: ContentFieldDef[] };

/** Where a drop would land: an index into the displayed list, and a section. */
type DropAt = {
  index: number;
  /** `undefined` keeps the field's section — see {@link placeField}. */
  group: string | null | undefined;
  /** Which edge is drawing the line. Render state only. */
  at: string;
};

type ContentFieldListProps = {
  fields: ContentFieldDef[];
  /** Grouped view: sections as headings, and a drag between them re-homes. */
  grouped: boolean;
  onEdit: (field: ContentFieldDef) => void;
  onRemove: (name: string) => void;
  onReorder: (placements: FieldPlacement[]) => void;
  /** Open the section dialog (rename + description). `null` = ungrouped bucket. */
  onEditGroup: (group: string | null) => void;
  /** Flip a field between full and half width. */
  onToggleSpan: (field: ContentFieldDef) => void;
};

/**
 * The list of declared fields, in the order a customer will meet them.
 *
 * Order is content, not decoration: it is the order of the customer's form, so
 * arranging it is real authoring work. Two views of the same list:
 *
 * - **Flat** — the stored order, exactly. A drag moves a field anywhere and
 *   never touches its section.
 * - **Grouped** — the same fields under their `group` headings, which is what
 *   the customer's form and the Sample tab actually render (`groupContentFields`
 *   is shared with both). Here a drag *between* headings re-homes the field, so
 *   sorting the form and sorting it into sections are one gesture.
 *
 * The arrows stay for the keyboard and for a one-place nudge, because HTML5 drag
 * and drop reaches neither; grouped, they are confined to the field's own section
 * (see {@link stepField}).
 */
export const ContentFieldList: FC<ContentFieldListProps> = ({
  fields,
  grouped,
  onEdit,
  onRemove,
  onReorder,
  onEditGroup,
  onToggleSpan,
}) => {
  const [dragging, setDragging] = useState<string>();
  const [dropAt, setDropAt] = useState<DropAt>();

  const sections: Section[] = grouped
    ? groupContentFields(fields).map((group) => ({
        name: group.name,
        fields: group.fields,
      }))
    : [{ name: null, fields }];

  // The displayed sequence, which grouped is *not* the stored one — every index
  // below is an index into this, and `onReorder` restamps `order` from it.
  const rows = placementsOf(sections.flatMap((section) => section.fields));
  const indexOf = (name: string) => rows.findIndex((row) => row.name === name);

  /** A section's stored `group` value, with the ungrouped bucket as `null`. */
  const groupOf = (section: Section) =>
    grouped ? section.fields[0]?.group || null : undefined;

  const reset = () => {
    setDragging(undefined);
    setDropAt(undefined);
  };

  const commit = () => {
    if (dragging && dropAt) {
      onReorder(placeField(rows, dragging, dropAt.index, dropAt.group));
    }
    reset();
  };

  const step = (name: string, direction: -1 | 1) =>
    stepField(rows, name, direction, { withinGroup: grouped });

  /**
   * Declared once, rendered twice — as the row's `⋯` menu and as its right-click
   * menu. `stepField` returning `null` is both "there is nowhere to go" and the
   * arrow's disabled state, so the two cannot disagree about whether a nudge is
   * possible either.
   */
  const actionsFor = (field: ContentFieldDef): RowAction[] => [
    { key: "edit", label: "Edit", icon: <PencilIcon />, run: () => onEdit(field) },
    // Width is a property, not a position — but it is arrangement work, so it
    // earns a one-click flip here beside the moves. Hidden for the controls
    // `spanOf` always renders full, same rule as the dialog's switch.
    ...(!["repeater", "textarea", "image"].includes(field.control)
      ? [
          {
            key: "toggle-span",
            label: field.span === "half" ? "Full width" : "Half width",
            icon: <Columns2Icon />,
            run: () => onToggleSpan(field),
          },
        ]
      : []),
    {
      key: "move-up",
      label: "Move up",
      icon: <ChevronUpIcon />,
      separated: true,
      disabled: !step(field.name, -1),
      run: () => {
        const next = step(field.name, -1);
        if (next) onReorder(next);
      },
    },
    {
      key: "move-down",
      label: "Move down",
      icon: <ChevronDownIcon />,
      disabled: !step(field.name, 1),
      run: () => {
        const next = step(field.name, 1);
        if (next) onReorder(next);
      },
    },
    {
      key: "delete",
      label: "Delete",
      icon: <TrashIcon />,
      separated: true,
      destructive: true,
      run: () => onRemove(field.name),
    },
  ];

  /**
   * The section header's actions — same declare-once-render-twice shape as the
   * rows. `moveGroup` returning `null` is both the move and the disabled state,
   * exactly as `stepField` is for a row.
   */
  const groupActionsFor = (section: Section): RowAction[] => {
    const group = groupOf(section) ?? null;
    return [
      {
        key: "edit-group",
        label: "Edit section…",
        icon: <PencilIcon />,
        run: () => onEditGroup(group),
      },
      {
        key: "group-up",
        label: "Move section up",
        icon: <ChevronUpIcon />,
        separated: true,
        disabled: !moveGroup(rows, group, -1),
        run: () => {
          const next = moveGroup(rows, group, -1);
          if (next) onReorder(next);
        },
      },
      {
        key: "group-down",
        label: "Move section down",
        icon: <ChevronDownIcon />,
        disabled: !moveGroup(rows, group, 1),
        run: () => {
          const next = moveGroup(rows, group, 1);
          if (next) onReorder(next);
        },
      },
    ];
  };

  const overRow = (event: DragEvent, field: ContentFieldDef) => {
    if (!dragging) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    // Over itself there is no move to make, and a line drawn on the row being
    // dragged reads as an edit that will not happen.
    if (field.name === dragging) return setDropAt(undefined);

    const rect = event.currentTarget.getBoundingClientRect();
    const before = event.clientY < rect.y + rect.height / 2;
    setDropAt({
      index: indexOf(field.name) + (before ? 0 : 1),
      // The row's own section, not the bucket's heading: they differ only for a
      // field whose `group` is literally the ungrouped heading, and the field's
      // own value is the one that round-trips.
      group: grouped ? field.group || null : undefined,
      at: `${field.name}:${before ? "before" : "after"}`,
    });
  };

  const overHeader = (event: DragEvent, section: Section) => {
    const first = section.fields[0];
    if (!dragging || !first) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    // A heading means "the top of this section" — the only way to reach position
    // zero of a section whose first row is the one being dragged.
    setDropAt({
      index: indexOf(first.name),
      group: groupOf(section),
      at: `head:${section.name}`,
    });
  };

  return (
    <div
      onDragEnd={reset}
      /**
       * Leaving the list clears the line. `dragend` already resets everything,
       * but it only fires when the drag *finishes* — without this, dragging out
       * over the canvas leaves an indicator promising a drop that is no longer
       * under the pointer. Guarded on `relatedTarget`, because `dragleave`
       * bubbles from every row the pointer crosses on the way.
       */
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node)) {
          setDropAt(undefined);
        }
      }}
    >
      {sections.map((section) => (
        <div key={section.name ?? "__flat"}>
          {section.name !== null && (
            <RowContextMenu actions={groupActionsFor(section)}>
              <div
                className={cn(
                  "flex items-center gap-1 border-b bg-muted/50 px-2 py-1 text-xs font-medium text-muted-foreground",
                  dropAt?.at === `head:${section.name}` &&
                    "border-b-0 border-t-2 border-t-primary",
                )}
                onDragOver={(event) => overHeader(event, section)}
                onDrop={(event) => {
                  event.preventDefault();
                  commit();
                }}
              >
                <span className="truncate">{section.name}</span>
                <span className="opacity-60">{section.fields.length}</span>
                <span className="ml-auto">
                  <RowActionsMenu
                    actions={groupActionsFor(section)}
                    label="Section actions"
                  />
                </span>
              </div>
            </RowContextMenu>
          )}

          {section.fields.map((field) => (
            // The right-click target is this wrapper rather than the `Item`
            // inside it: a trigger overwrites `data-slot`, and the wrapper has
            // none to lose. Same reason as the Layers row's `contents` box.
            <RowContextMenu key={field.name} actions={actionsFor(field)}>
              <div
                draggable
                onDragStart={(event) => {
                  event.dataTransfer.effectAllowed = "move";
                  // Some browsers refuse to start a drag with no payload at all.
                  event.dataTransfer.setData("text/plain", field.name);
                  setDragging(field.name);
                }}
                onDragOver={(event) => overRow(event, field)}
                onDrop={(event) => {
                  event.preventDefault();
                  commit();
                }}
                className={cn(
                  "border-y-2 border-transparent",
                  dropAt?.at === `${field.name}:before` && "border-t-primary",
                  dropAt?.at === `${field.name}:after` && "border-b-primary",
                  dragging === field.name && "opacity-50",
                )}
              >
                <Item className="p-1 gap-1">
                  <GripVerticalIcon className="size-4 shrink-0 cursor-grab text-muted-foreground" />
                  <ItemContent className="min-w-0">
                    <div className="flex items-baseline gap-1 min-w-0">
                      <span className="truncate text-sm">{field.label}</span>
                      {field.required && (
                        <span
                          className="text-destructive text-xs"
                          title="Required"
                        >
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
                      {/* Through `spanOf`, not the raw key, so a stale span on
                          a control that renders full shows nothing. */}
                      {spanOf(field) === "half" ? " · ½ width" : ""}
                      {/* Grouped, the heading above already says it. */}
                      {!grouped && field.group ? ` · ${field.group}` : ""}
                    </div>
                  </ItemContent>
                  <ItemActions>
                    <RowActionsMenu actions={actionsFor(field)} />
                  </ItemActions>
                </Item>
                <Separator />
              </div>
            </RowContextMenu>
          ))}
        </div>
      ))}
    </div>
  );
};
