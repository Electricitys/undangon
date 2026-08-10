"use client";

import Link from "next/link";
import Image from "next/image";
import { useList } from "@refinedev/core";
import { useDocumentTitle } from "@refinedev/nextjs-router/pages";
import { ShapesIcon } from "lucide-react";
import {
  ListView,
  ListViewHeader,
} from "@/components/refine-ui/views/list-view";
import { useSpace } from "@/components/providers/space-provider";
import { Badge } from "@repo/ui/components/ui/badge";
import { AspectRatio } from "@repo/ui/components/ui/aspect-ratio";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@repo/ui/components/ui/empty";
import { blockRoleLabel, formatPrice } from "@/components/constants";
import { useOrigin } from "@/components/hooks/use-hostname";
import type { Block, Media } from "@/components/providers/payload-types";

/**
 * The space's saved blocks.
 *
 * Note there is no "New block" button, and that is the point: a block is
 * *captured* from a design rather than authored from a blank page. The empty
 * state says where the gesture lives instead of offering a form that would
 * produce an empty row.
 */
export default function BlockList() {
  const { activeTeamId } = useSpace();
  const origin = useOrigin();

  useDocumentTitle("Blocks");

  const {
    result,
    query: { isFetched },
  } = useList<Block>({
    resource: "blocks",
    filters: activeTeamId
      ? [{ field: "team", operator: "eq", value: activeTeamId }]
      : [],
    queryOptions: { enabled: activeTeamId != null },
    sorters: [{ field: "updatedAt", order: "desc" }],
    pagination: { pageSize: 60 },
  });

  const imageOf = (block: Block): string | null => {
    const asset = (block.thumbnailAsset ?? block.coverAsset) as Media | null;
    if (!asset || typeof asset !== "object") return null;
    const path = asset.thumbnailURL ?? asset.url;
    return path ? `${origin}${path}` : null;
  };

  return (
    <ListView>
      <ListViewHeader />

      <div className="grid grid-cols-2 gap-4 px-11 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
        {isFetched && result.data.length === 0 && (
          <Empty className="col-span-2 md:col-span-3 lg:col-span-4 xl:col-span-5">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <ShapesIcon />
              </EmptyMedia>
              <EmptyTitle>No blocks yet</EmptyTitle>
              <EmptyDescription>
                Open any invitation or template in the editor, select a section, and
                choose <span className="font-medium">Save as block</span>. It lands here,
                ready to drop into anything else you make.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        )}

        {result.data.map((block) => {
          const image = imageOf(block);
          const model = block.listing?.model ?? "free";
          return (
            <Link
              key={block.id}
              href={`/blocks/edit/${block.id}`}
              className="group flex flex-col gap-2"
            >
              <AspectRatio
                ratio={4 / 3}
                className="bg-muted relative overflow-hidden rounded-md border transition-colors group-hover:border-primary"
              >
                {image ? (
                  <Image
                    src={image}
                    alt=""
                    fill
                    sizes="240px"
                    className="object-cover"
                    unoptimized
                  />
                ) : (
                  <div className="text-muted-foreground flex h-full items-center justify-center">
                    <ShapesIcon className="size-6" />
                  </div>
                )}
              </AspectRatio>

              <div className="space-y-1">
                <p className="truncate text-sm font-medium">{block.title}</p>
                <div className="flex flex-wrap items-center gap-1">
                  <Badge variant="outline" className="text-[11px]">
                    {blockRoleLabel(block.role)}
                  </Badge>
                  {block.visibility !== "public" && (
                    <Badge variant="secondary" className="text-[11px]">
                      {block.visibility === "unlisted" ? "Unlisted" : "Private"}
                    </Badge>
                  )}
                  {block.listing?.status === "listed" && (
                    <Badge className="text-[11px]">
                      {model === "exclusive"
                        ? formatPrice(
                            block.listing?.priceCents,
                            block.listing?.currency ?? "IDR",
                          )
                        : model === "included"
                          ? "With a plan"
                          : "Free"}
                    </Badge>
                  )}
                </div>
              </div>
            </Link>
          );
        })}
      </div>
    </ListView>
  );
}
