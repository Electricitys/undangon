"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useCustom, useGetIdentity, useOne, useUpdate } from "@refinedev/core";
import { useParams } from "next/navigation";
import { useDocumentTitle } from "@refinedev/nextjs-router/pages";
import { toast } from "sonner";
import { PencilRulerIcon, ShapesIcon, StoreIcon } from "lucide-react";
import { Button } from "@repo/ui/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/ui/card";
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
import {
  BLOCK_ROLE_LABELS,
  DESIGNER_ROLES,
  blockRoleLabel,
} from "@/components/constants";
import { useOrigin } from "@/components/hooks/use-hostname";
import { CoverImageField } from "@/components/pages/panel/cover-image-field";
import type { EntitlementsResponse } from "@/components/pages/panel/billing/types";
import type { Block, Media, User } from "@/components/providers/payload-types";

/**
 * A block's details, and its shop terms.
 *
 * The design itself is not edited here — that is the block editor, one click
 * away. This page owns the metadata a *listing* needs (name, section, the cover
 * a buyer actually sees) and the two decisions that are not design decisions:
 * publish, and sell.
 */
export default function BlockEdit() {
  const params = useParams();
  const id = params?.id as string;
  const origin = useOrigin();
  const { data: user } = useGetIdentity<User>();

  useDocumentTitle("Block");

  const { result: record, query } = useOne<Block>({ resource: "blocks", id });
  const { mutateAsync: update, mutation } = useUpdate();

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [role, setRole] = useState("other");
  const [visibility, setVisibility] = useState("private");
  /**
   * The whole `Media` when we have it, because picking an image has to show it
   * straight away and an id on its own carries no URL.
   *
   * A bare id is still accepted, and that is the point: were this narrowed to
   * `Media | null`, a record that ever came back at depth 0 would seed `null`
   * here and the next Save would send `coverAsset: null` — silently deleting a
   * cover the user never touched.
   */
  const [cover, setCover] = useState<Media | number | null>(null);

  useEffect(() => {
    if (!record) return;
    setTitle(record.title ?? "");
    setDescription(record.description ?? "");
    setRole(record.role ?? "other");
    setVisibility(record.visibility ?? "private");
    setCover((record.coverAsset as Media | number | null) ?? null);
  }, [record]);

  const block = record;

  // Read from the plan of the team that *owns* the block, not the active space —
  // they are not always the same one.
  const ownerTeamId =
    typeof block?.team === "object" ? block?.team?.id : (block?.team ?? null);
  const { result: entitlementsResult } = useCustom<EntitlementsResponse>({
    url: `/teams/${ownerTeamId}/entitlements`,
    method: "get",
    queryOptions: { enabled: ownerTeamId != null },
  });
  const canSell = Boolean(entitlementsResult?.data?.entitlements?.canSellTemplates);

  const isDesigner = (user?.roles ?? []).some((r) => DESIGNER_ROLES.includes(r ?? ""));

  const save = async () => {
    try {
      await update({
        resource: "blocks",
        id,
        // `null` clears the relationship, dropping the block back to its
        // automatic canvas snapshot.
        values: {
          title,
          description,
          role,
          coverAsset: (typeof cover === "object" ? cover?.id : cover) ?? null,
        },
        successNotification: false,
        errorNotification: false,
      });
      toast.success("Block details saved.");
      void query?.refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save the block.");
    }
  };

  /**
   * Visibility is written through its own endpoint, never through a document
   * PATCH — the same rule templates and invitations follow, so an ordinary save
   * can never take something public by accident.
   */
  const setPublished = async (next: string) => {
    setVisibility(next);
    try {
      const res = await fetch(`/api/blocks/publish/${id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ visibility: next }),
      });
      if (!res.ok) throw new Error("Could not change visibility.");
      toast.success(
        next === "private" ? "Block is private again." : "Block published.",
      );
      void query?.refetch();
    } catch (err) {
      setVisibility(block?.visibility ?? "private");
      toast.error(err instanceof Error ? err.message : "Could not change visibility.");
    }
  };

  return (
    <div className="mx-auto grid max-w-6xl gap-6 px-6 py-8 lg:grid-cols-[1fr_360px]">
      <div className="space-y-6">
        <Card>
          <CardHeader>
            <div className="flex items-start justify-between gap-3">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <ShapesIcon className="text-muted-foreground size-4" />
                  {block?.title ?? "Block"}
                </CardTitle>
                <CardDescription>
                  {blockRoleLabel(block?.role)} · saved to this space
                </CardDescription>
              </div>
              {block?.slug && (
                <Button asChild size="sm" variant="outline">
                  <Link href={`/blocks/editor/${block.slug}`}>
                    <PencilRulerIcon className="size-4" />
                    Open in editor
                  </Link>
                </Button>
              )}
            </div>
          </CardHeader>

          <CardContent className="space-y-4">
            <CoverImageField
              cover={cover}
              thumbnail={block?.thumbnailAsset}
              onChange={setCover}
              alt={block?.title ?? "Block preview"}
              origin={origin}
              ratio={16 / 9}
              emptyHint="Save the block from the editor to get a snapshot, or choose a cover."
            />

            <div className="space-y-1.5">
              <Label htmlFor="title">Name</Label>
              <Input
                id="title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="role">Section</Label>
              <Select value={role} onValueChange={setRole}>
                <SelectTrigger id="role">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(BLOCK_ROLE_LABELS).map(([value, label]) => (
                    <SelectItem key={value} value={value}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="description">Description</Label>
              <Textarea
                id="description"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="What is this block for? Required before you can list it."
              />
            </div>

            <Button onClick={save} disabled={mutation.isPending || !title.trim()}>
              Save details
            </Button>
          </CardContent>
        </Card>
      </div>

      <div className="space-y-6">
        <Card>
          <CardHeader>
            <div className="flex items-start justify-between gap-2">
              <div>
                <CardTitle>Visibility</CardTitle>
                <CardDescription>
                  A block is only reachable by other people once it is public.
                </CardDescription>
              </div>
              <Badge variant={visibility === "public" ? "default" : "outline"}>
                {visibility === "public"
                  ? "Public"
                  : visibility === "unlisted"
                    ? "Unlisted"
                    : "Private"}
              </Badge>
            </div>
          </CardHeader>
          <CardContent>
            <Select value={visibility} onValueChange={setPublished}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="private">Private — only this space</SelectItem>
                <SelectItem value="unlisted">Unlisted — anyone with a link</SelectItem>
                <SelectItem value="public">Public — can be listed for sale</SelectItem>
              </SelectContent>
            </Select>
          </CardContent>
        </Card>

        {isDesigner ? (
          <MarketplaceListingCard
            itemId={id}
            resource="blocks"
            noun="block"
            listing={block?.listing as MarketplaceListingTerms | null}
            isPublic={visibility === "public"}
            canSell={canSell}
            onChanged={() => query?.refetch()}
          />
        ) : (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <StoreIcon className="text-muted-foreground size-4" />
                Selling
              </CardTitle>
              <CardDescription>
                Anyone can save blocks for their own use. Selling them in the
                marketplace is for designer accounts.
              </CardDescription>
            </CardHeader>
          </Card>
        )}
      </div>
    </div>
  );
}
