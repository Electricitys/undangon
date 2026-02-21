import { dataProvider } from "@/components/providers/data-provider";
import {
  Block as BlockSchema,
  Media,
  User,
} from "@/components/providers/payload-types";
import { BlocksResultProps, useEditor } from "@grapesjs/react";
import { useList } from "@refinedev/core";
import { useQuery } from "@tanstack/react-query";
import { FC, useEffect } from "react";
import { useUser } from "../../panel/auth-route";
import { AspectRatio } from "@repo/ui/components/ui/aspect-ratio";
import { cn } from "@repo/ui/lib/utils";
import {
  Block,
  BlockProperties,
  ComponentDefinition,
  ContentType,
  SetOptions,
} from "grapesjs";
import {
  ModelFetchOptions,
  _StringKey,
  Silenceable,
  Model,
  ModelDestroyOptions,
  ModelSaveOptions,
  _Omit,
  EventHandler,
} from "backbone";

export type UserBlockManagerProps = {
  onSubmit?: () => void;
  onRemove?: () => void;

  blocks?: BlockSchema[];
} & Pick<BlocksResultProps, "mapCategoryBlocks" | "dragStart" | "dragStop">;

export const UserBlocks: FC<UserBlockManagerProps> = ({
  dragStart,
  dragStop,
  mapCategoryBlocks,
}) => {
  const editor = useEditor();
  const { user } = useUser();

  const { result } = useList<BlockSchema>({
    resource: "blocks",
    filters: [
      {
        field: "owner",
        operator: "eq",
        value: user?.id,
      },
    ],
    queryOptions: {
      refetchOnMount: false,
    },
  });

  const data = mapCategoryBlocks.get("User Blocks");

  useEffect(() => {
    if (!result.data) return;
    const Blocks = editor.Blocks;
    result.data.map(({ id, title, slug, owner, thumbnailAsset, content }) => {
      const preview = thumbnailAsset as Media | undefined;
      const user = owner as User;
      const blockContent = content as BlockSchema["content"];
      Blocks.add(`user_block-${id}-${slug}`, {
        ...content,
        content: {
          ...blockContent,
        },
        category: "User Blocks",
        label: `${title} • ${user.username}`,
        media: `<img class="size-full block" draggable="false" src="${preview || "https://placehold.co/100x100?name=User+Block"}"/>`,
      });
    });
  }, [result.data]);

  return (
    <div className="grid grid-cols-2 gap-3 p-3">
      {data?.map((block) => {
        return (
          <div
            key={block.getId()}
            draggable
            className={cn(
              "flex flex-col gap-1 border rounded cursor-pointer py-2 px-2 transition-colors bg-background",
            )}
            onDragStart={(ev) => dragStart(block, ev.nativeEvent)}
            onDragEnd={() => dragStop(false)}
          >
            <AspectRatio
              ratio={1}
              className="rounded-md border overflow-hidden"
              dangerouslySetInnerHTML={{ __html: block.getMedia()! }}
            />
            <div className="text-xs whitespace-nowrap truncate w-full">
              <span>{block.getLabel()}</span>
              {/* <span className="px-1">•</span>
              <span>{title}</span> */}
            </div>
          </div>
        );
      })}
    </div>
  );
};
