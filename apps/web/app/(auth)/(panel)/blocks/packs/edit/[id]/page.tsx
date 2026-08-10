"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { useCustom, useList, useOne, useUpdate } from "@refinedev/core";
import { useDocumentTitle } from "@refinedev/nextjs-router/pages";
import { toast } from "sonner";
import { PackageIcon } from "lucide-react";
import { Button } from "@repo/ui/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/ui/card";
import { Checkbox } from "@repo/ui/components/ui/checkbox";
import { Input } from "@repo/ui/components/ui/input";
import { Label } from "@repo/ui/components/ui/label";
import { Textarea } from "@repo/ui/components/ui/textarea";
import { Badge } from "@repo/ui/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/components/ui/select";
import {
  MarketplaceListingCard,
  type MarketplaceListingTerms,
} from "@/components/pages/panel/marketplace-listing-card";
import { blockRoleLabel, formatPrice } from "@/components/constants";
import { useSpace } from "@/components/providers/space-provider";
import type { EntitlementsResponse } from "@/components/pages/panel/billing/types";
import type { Block, BlockPack } from "@/components/providers/payload-types";

const relId = (value: unknown): number | null =>
  typeof value === "object" && value !== null
    ? ((value as { id?: number }).id ?? null)
    : ((value as number | null) ?? null);

/**
 * A pack's contents and its shop terms.
 *
 * Membership is a checklist of the space's own blocks rather than a search: the
 * listing validator refuses a pack containing somebody else's work, so offering
 * to add it would be offering something that cannot be submitted.
 */
export default function BlockPackEdit() {
  const params = useParams();
  const id = params?.id as string;
  const { activeTeamId } = useSpace();
  useDocumentTitle("Block pack");

  const { result: pack, query } = useOne<BlockPack>({
    resource: "block-packs",
    id,
  });
  const { mutateAsync: update, mutation } = useUpdate();

  const { result: blocksResult } = useList<Block>({
    resource: "blocks",
    filters: activeTeamId
      ? [{ field: "team", operator: "eq", value: activeTeamId }]
      : [],
    queryOptions: { enabled: activeTeamId != null },
    pagination: { pageSize: 200 },
    sorters: [{ field: "updatedAt", order: "desc" }],
  });

  const { result: entitlementsResult } = useCustom<EntitlementsResponse>({
    url: `/teams/${activeTeamId}/entitlements`,
    method: "get",
    queryOptions: { enabled: activeTeamId != null },
  });
  const canSell = Boolean(entitlementsResult?.data?.entitlements?.canSellTemplates);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [visibility, setVisibility] = useState("private");
  const [members, setMembers] = useState<number[]>([]);

  useEffect(() => {
    if (!pack) return;
    setTitle(pack.title ?? "");
    setDescription(pack.description ?? "");
    setVisibility(pack.visibility ?? "private");
    setMembers((pack.blocks ?? []).map(relId).filter((v): v is number => v != null));
  }, [pack]);

  const save = async () => {
    try {
      await update({
        resource: "block-packs",
        id,
        values: { title, description, blocks: members },
        successNotification: false,
        errorNotification: false,
      });
      toast.success("Pack saved.");
      void query?.refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save the pack.");
    }
  };

  /** Visibility goes through its own endpoint, never a document PATCH. */
  const setPublished = async (next: string) => {
    setVisibility(next);
    try {
      const res = await fetch(`/api/block-packs/publish/${id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ visibility: next }),
      });
      if (!res.ok) throw new Error("Could not change visibility.");
      void query?.refetch();
    } catch (err) {
      setVisibility(pack?.visibility ?? "private");
      toast.error(err instanceof Error ? err.message : "Could not change visibility.");
    }
  };

  const toggle = (blockId: number) =>
    setMembers((prev) =>
      prev.includes(blockId)
        ? prev.filter((v) => v !== blockId)
        : [...prev, blockId],
    );

  return (
    <div className="mx-auto grid max-w-6xl gap-6 px-6 py-8 lg:grid-cols-[1fr_360px]">
      <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <PackageIcon className="text-muted-foreground size-4" />
              {pack?.title ?? "Pack"}
            </CardTitle>
            <CardDescription>{members.length} blocks in this pack</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="title">Name</Label>
              <Input
                id="title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="description">Description</Label>
              <Textarea
                id="description"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
            <Button onClick={save} disabled={mutation.isPending || !title.trim()}>
              Save pack
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>What is in it</CardTitle>
            <CardDescription>
              Only your own blocks. Adding one later gives it to everyone who already
              bought this pack.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {blocksResult.data.length === 0 && (
              <p className="text-muted-foreground text-sm">
                You have not saved any blocks yet.
              </p>
            )}
            {blocksResult.data.map((block) => (
              <label
                key={block.id}
                className="hover:bg-muted/50 flex cursor-pointer items-center gap-3 rounded-md border p-3"
              >
                <Checkbox
                  checked={members.includes(block.id)}
                  onCheckedChange={() => toggle(block.id)}
                />
                <span className="grow text-sm font-medium">{block.title}</span>
                <Badge variant="outline" className="text-[11px]">
                  {blockRoleLabel(block.role)}
                </Badge>
                {block.listing?.model === "exclusive" && (
                  <span className="text-muted-foreground text-xs">
                    {formatPrice(
                      block.listing?.priceCents,
                      block.listing?.currency ?? "IDR",
                    )}{" "}
                    alone
                  </span>
                )}
              </label>
            ))}
          </CardContent>
        </Card>
      </div>

      <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Visibility</CardTitle>
            <CardDescription>
              A pack must be public before it can be listed.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Select value={visibility} onValueChange={setPublished}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="private">Private</SelectItem>
                <SelectItem value="unlisted">Unlisted</SelectItem>
                <SelectItem value="public">Public</SelectItem>
              </SelectContent>
            </Select>
          </CardContent>
        </Card>

        <MarketplaceListingCard
          itemId={id}
          resource="block-packs"
          noun="pack"
          listing={pack?.listing as MarketplaceListingTerms | null}
          isPublic={visibility === "public"}
          canSell={canSell}
          onChanged={() => query?.refetch()}
        />
      </div>
    </div>
  );
}
