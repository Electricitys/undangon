"use client";

import { Invitation, Media, User } from "@/components/providers/payload-types";
import {
  ListView,
  ListViewHeader,
} from "@/components/refine-ui/views/list-view";
import { useList } from "@refinedev/core";
import { useSpace } from "@/components/providers/space-provider";
import { AspectRatio } from "@repo/ui/components/ui/aspect-ratio";
import { Button } from "@repo/ui/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@repo/ui/components/ui/empty";
import dayjs from "dayjs";
import { FolderCodeIcon, PlusIcon } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

export default function InvitationList() {
  const { activeTeamId } = useSpace();
  const {
    result,
    query: { isFetched },
  } = useList<Invitation>({
    resource: "invitations",
    filters: activeTeamId
      ? [{ field: "team", operator: "eq", value: activeTeamId }]
      : [],
    queryOptions: { enabled: activeTeamId != null },
    meta: {
      select: {
        thumbnailAsset: true,
        title: true,
        slug: true,
        owner: true,
        updatedAt: true,
        // No publish badge here on purpose: an invitation's publish flag lives
        // inside `data`, and selecting the whole project JSON for every card
        // would cost far more than the badge is worth.
      },
    },
  });

  return (
    <ListView>
      <ListViewHeader />
      <div className="px-11 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
        {isFetched && result.data.length === 0 && (
          <Empty className="col-span-2 sm:col-span-6 lg:col-span-6">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <FolderCodeIcon />
              </EmptyMedia>
              <EmptyTitle>No Invitation Yet</EmptyTitle>
              <EmptyDescription>
                You haven&apos;t created any invitation yet. Get started by
                creating your first invitation.
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent className="flex-row justify-center gap-2">
              <Button asChild>
                <Link href={`/invitations/create`}>
                  <PlusIcon />
                  Create Invitation
                </Link>
              </Button>
            </EmptyContent>
          </Empty>
        )}
        {result.data.map((invitation) => {
          const thumbnail = invitation.thumbnailAsset as Media | null;
          const owner = invitation.owner as User;
          return (
            <Link
              key={invitation.id}
              href={`/invitations/edit/${invitation.id}`}
            >
              <div className="rounded-lg overflow-hidden">
                <AspectRatio
                  ratio={4 / 3}
                  className="bg-muted dark:bg-muted-foreground"
                >
                  <Image
                    className="object-contain size-full"
                    style={{ backgroundImage: "var(--srg-bg-checker)" }}
                    alt={thumbnail?.alt || "placeholder"}
                    height={thumbnail?.height || 384}
                    width={thumbnail?.width || 480}
                    src={
                      thumbnail?.thumbnailURL ||
                      "https://placehold.co/384x480.webp?text=No+preview+yet"
                    }
                  />
                </AspectRatio>
              </div>
              <div className="pt-2">
                <Button variant={"link"} className="p-0 size-auto mb-1">
                  {invitation.title}
                </Button>
                <p className="text-xs text-muted-foreground">
                  Edited {dayjs.duration(invitation.updatedAt).humanize()}
                  <span className="px-1">•</span>
                  {owner.name || owner.username || "No user"}
                </p>
                <p className="text-xs text-muted-foreground"></p>
              </div>
            </Link>
          );
        })}
      </div>
    </ListView>
  );
}
