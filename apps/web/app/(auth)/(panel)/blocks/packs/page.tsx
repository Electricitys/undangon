"use client";

import Link from "next/link";
import { useList } from "@refinedev/core";
import { useDocumentTitle } from "@refinedev/nextjs-router/pages";
import { PackageIcon, PlusIcon } from "lucide-react";
import {
  ListView,
  ListViewHeader,
} from "@/components/refine-ui/views/list-view";
import { useSpace } from "@/components/providers/space-provider";
import { Badge } from "@repo/ui/components/ui/badge";
import { Button } from "@repo/ui/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@repo/ui/components/ui/empty";
import { formatPrice } from "@/components/constants";
import type { BlockPack } from "@/components/providers/payload-types";

/** The space's block packs — a matching set of blocks sold as one purchase. */
export default function BlockPackList() {
  const { activeTeamId } = useSpace();
  useDocumentTitle("Block packs");

  const {
    result,
    query: { isFetched },
  } = useList<BlockPack>({
    resource: "block-packs",
    filters: activeTeamId
      ? [{ field: "team", operator: "eq", value: activeTeamId }]
      : [],
    queryOptions: { enabled: activeTeamId != null },
    sorters: [{ field: "updatedAt", order: "desc" }],
  });

  return (
    <ListView>
      <ListViewHeader />

      <div className="space-y-3 px-11">
        <div className="flex justify-end">
          <Button asChild size="sm">
            <Link href="/blocks/packs/create">
              <PlusIcon className="size-4" />
              New pack
            </Link>
          </Button>
        </div>

        {isFetched && result.data.length === 0 && (
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <PackageIcon />
              </EmptyMedia>
              <EmptyTitle>No packs yet</EmptyTitle>
              <EmptyDescription>
                A pack is a matching set of your blocks — a cover, a gallery, an RSVP
                and a footer in one style — sold as a single purchase.
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button asChild>
                <Link href="/blocks/packs/create">Create a pack</Link>
              </Button>
            </EmptyContent>
          </Empty>
        )}

        <div className="grid gap-3">
          {result.data.map((pack) => (
            <Link
              key={pack.id}
              href={`/blocks/packs/edit/${pack.id}`}
              className="hover:border-primary flex items-center justify-between rounded-lg border p-4 transition-colors"
            >
              <div>
                <p className="font-medium">{pack.title}</p>
                <p className="text-muted-foreground text-xs">
                  {pack.blocks?.length ?? 0} blocks
                </p>
              </div>
              <div className="flex items-center gap-2">
                {pack.visibility !== "public" && (
                  <Badge variant="secondary">
                    {pack.visibility === "unlisted" ? "Unlisted" : "Private"}
                  </Badge>
                )}
                {pack.listing?.status === "listed" && (
                  <Badge>
                    {pack.listing?.model === "exclusive"
                      ? formatPrice(
                          pack.listing?.priceCents,
                          pack.listing?.currency ?? "IDR",
                        )
                      : pack.listing?.model === "included"
                        ? "With a plan"
                        : "Free"}
                  </Badge>
                )}
              </div>
            </Link>
          ))}
        </div>
      </div>
    </ListView>
  );
}
