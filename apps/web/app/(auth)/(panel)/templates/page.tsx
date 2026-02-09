"use client";

import { Media, Template, User } from "@/components/providers/payload-types";
import {
  ListView,
  ListViewHeader,
} from "@/components/refine-ui/views/list-view";
import Link from "next/link";
import dayjs from "dayjs";
import { FolderCodeIcon, PlusIcon } from "lucide-react";
import { useList } from "@refinedev/core";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@repo/ui/components/ui/empty";
import { Button } from "@repo/ui/components/ui/button";
import { AspectRatio } from "@repo/ui/components/ui/aspect-ratio";
import Image from "next/image";
import { useDocumentTitle } from "@refinedev/nextjs-router/pages";

export default function TemplateList() {
  const {
    result,
    query: { isFetched },
  } = useList<Template>({
    resource: "templates",
    meta: {
      select: {},
    },
  });

  useDocumentTitle({ i18nKey: "documentTitle.templates.list" });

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
              <EmptyTitle>No Template Yet</EmptyTitle>
              <EmptyDescription>
                You haven&apos;t created any template yet. Get started by
                creating your first template.
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent className="flex-row justify-center gap-2">
              <Button asChild>
                <Link href={`/templates/create`}>
                  <PlusIcon />
                  Create Invitation
                </Link>
              </Button>
            </EmptyContent>
          </Empty>
        )}
        {result.data.map((template) => {
          const thumbnail = template.thumbnailAsset as Media | null;
          const owner = template.owner as User;
          return (
            <Link key={template.id} href={`/templates/edit/${template.id}`}>
              <div className="rounded-lg overflow-hidden border">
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
                  {template.title}
                </Button>
                <p className="text-xs text-muted-foreground">
                  Edited {dayjs.duration(template.updatedAt).humanize()}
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
