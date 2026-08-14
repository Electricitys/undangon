import * as React from "react";
import { BlocksResultProps } from "@grapesjs/react";
import type { Block } from "grapesjs";
import { cn } from "@repo/ui/lib/utils";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@repo/ui/components/ui/collapsible";
import { BlocksIcon, ChevronDownIcon, Repeat2Icon } from "lucide-react";
import { blockCategoryOrder, JIT_CATEGORY_ID } from "../../../blocks/categories";

/**
 * Note this takes `blocks`, **not** `mapCategoryBlocks`.
 *
 * `@grapesjs/react` builds that map by reducing over `block.getCategoryLabel()`,
 * which returns a bare string — so the map is `Map<label, Block[]>` and everything
 * else about the category is thrown away. That costs three things this panel needs:
 * the category's **id** (so the just-in-time filter can match an id rather than a
 * display label), its **order**, and its **open** default. All three survive on
 * `block.category`, which is the live `Category` model, so we group from `blocks`
 * ourselves.
 *
 * It also means an emptied category simply stops rendering. GrapesJS never removes
 * a `Category` once registered — `syncRepeatBlocks` clears its blocks and leaves
 * "Content" behind in `BlockManager.getCategories()` — so grouping from the blocks
 * that actually exist is the only way that section disappears with them.
 */
export type CustomBlockManagerProps = Pick<
  BlocksResultProps,
  "blocks" | "dragStart" | "dragStop"
>;

/** A block registered with no category at all. Renders last, under one heading. */
const UNCATEGORIZED = "__uncategorized__";

type BlockGroup = {
  id: string;
  label: string;
  order: number;
  /** The category's default, which the user can override for the session. */
  open: boolean;
  blocks: Block[];
};

export default function BlockManager({
  blocks,
  dragStart,
  dragStop,
}: CustomBlockManagerProps) {
  const groups = React.useMemo<BlockGroup[]>(() => {
    const byId = new Map<string, BlockGroup>();

    for (const block of blocks) {
      const category = block.category;
      const id = category?.getId() ?? UNCATEGORIZED;

      /**
       * The asset manager and the block library both bridge a native drag into
       * GrapesJS by registering a throwaway block under this id and removing it on
       * `block:drag:stop`. It exists for the length of one gesture and must never
       * paint as a section.
       */
      if (id === JIT_CATEGORY_ID) continue;

      let group = byId.get(id);
      if (!group) {
        group = {
          id,
          label: category?.getLabel() ?? "Other",
          order: blockCategoryOrder(category?.get("order")),
          open: category?.get("open") ?? true,
          blocks: [],
        };
        byId.set(id, group);
      }
      group.blocks.push(block);
    }

    // `Category.order` is only ever read by GrapesJS as a CSS flex `order` on its
    // own panel, so a custom renderer has to sort explicitly or it inherits
    // registration order — which is plugin-array order, and an accident.
    return Array.from(byId.values()).sort((a, b) => a.order - b.order);
  }, [blocks]);

  /**
   * Collapse state, per category, for this session.
   *
   * Controlled rather than `defaultOpen`, because `BlocksProvider` re-renders on
   * every `Blocks.events.custom` and `syncRepeatBlocks` fires that on every
   * content-field edit — categories appear and disappear underneath us. An
   * override wins over the category's declared default; absent an override the
   * default applies, so a newly-appearing "Content" arrives collapsed.
   */
  const [overrides, setOverrides] = React.useState<Record<string, boolean>>({});

  return (
    <div className="gjs-custom-block-manager text-left">
      <div className="h-11 border-b flex gap-2 items-center p-2 text-sm font-medium">
        <BlocksIcon className="h-4 w-4" /> Blocks
      </div>
      {groups.map((group) => (
        <Collapsible
          key={group.id}
          open={overrides[group.id] ?? group.open}
          onOpenChange={(next) => {
            setOverrides((prev) => ({ ...prev, [group.id]: next }));
            // Write through to the category, the way GrapesJS's own CategoryView
            // does on toggle: one source of truth, and it survives a remount of
            // this panel (switching sidebar tabs unmounts it).
            group.blocks[0]?.category?.set("open", next);
          }}
          className="border-b"
        >
          <CollapsibleTrigger className="w-full flex items-center justify-between gap-2 text-sm p-2 border-b hover:bg-accent/50 transition-colors">
            <span>{group.label}</span>
            <ChevronDownIcon className="h-4 w-4 shrink-0 opacity-60 transition-transform [[data-state=closed]_&]:-rotate-90" />
          </CollapsibleTrigger>
          <CollapsibleContent>
            <div className="grid grid-cols-2 gap-2 p-2">
              {group.blocks.map((block) => {
                /**
                 * `getMedia()` is `string | undefined`, and the runtime repeat
                 * blocks pass no `media` at all. This used to be force-unwrapped:
                 * it never threw — React skips `dangerouslySetInnerHTML` when
                 * `__html` is nullish — it just rendered an empty 40×40 hole.
                 */
                const media = block.getMedia();
                const label = block.getLabel();

                return (
                  <div
                    key={block.getId()}
                    draggable
                    className={cn(
                      "flex flex-col items-center border rounded cursor-pointer py-2 px-5 transition-colors hover:bg-accent/50",
                    )}
                    onDragStart={(ev) => dragStart(block, ev.nativeEvent)}
                    onDragEnd={() => dragStop(false)}
                  >
                    {media ? (
                      <div
                        className="h-10 w-10"
                        dangerouslySetInnerHTML={{ __html: media }}
                      />
                    ) : (
                      <Repeat2Icon className="h-10 w-10 p-2 opacity-60" />
                    )}
                    <div className="text-sm text-center w-full" title={label}>
                      {label}
                    </div>
                  </div>
                );
              })}
            </div>
          </CollapsibleContent>
        </Collapsible>
      ))}
    </div>
  );
}
