"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useList } from "@refinedev/core";
import { useDocumentTitle } from "@refinedev/nextjs-router/pages";
import { LayoutTemplateIcon, PlusIcon } from "lucide-react";
import { AspectRatio } from "@repo/ui/components/ui/aspect-ratio";
import { Badge } from "@repo/ui/components/ui/badge";
import { Button } from "@repo/ui/components/ui/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@repo/ui/components/ui/empty";
import {
  ListView,
  ListViewHeader,
} from "@/components/refine-ui/views/list-view";
import { Media, Template } from "@/components/providers/payload-types";
import {
  TEMPLATE_CATEGORY_OPTIONS,
  templateCategoryLabel,
} from "@/components/constants";
import { useOrigin } from "@/components/hooks/use-hostname";

const ALL = "all";

/**
 * The customer-facing template catalog: browse published designs by event type,
 * then start an invitation from one.
 *
 * A sibling route rather than `/templates/browse`, because everything under
 * `/templates` is designer-gated by its layout. The distinction is the point of
 * the customer/designer split: designers *author* templates at `/templates`,
 * customers *use* them here.
 *
 * Not space-scoped — a public template is meant to be reusable by anyone, so
 * filtering by the active team would hide the entire library.
 */
export default function TemplateCatalogPage() {
  useDocumentTitle("Browse Templates");

  const [category, setCategory] = useState<string>(ALL);
  const origin = useOrigin();

  const {
    result,
    query: { isFetched },
  } = useList<Template>({
    resource: "templates",
    pagination: { pageSize: 60 },
    filters: [
      { field: "visibility", operator: "eq", value: "public" },
      ...(category === ALL
        ? []
        : [{ field: "category", operator: "eq" as const, value: category }]),
    ],
    meta: {
      select: {
        title: true,
        description: true,
        category: true,
        slug: true,
        thumbnailAsset: true,
      },
      depth: 1,
    },
  });

  const templates = result?.data ?? [];

  const tabs = useMemo(
    () => [{ label: "All", value: ALL }, ...TEMPLATE_CATEGORY_OPTIONS],
    [],
  );

  return (
    <ListView>
      <ListViewHeader />

      <div className="px-11 pb-4 flex flex-wrap gap-2">
        {tabs.map((tab) => (
          <Button
            key={tab.value}
            size="sm"
            variant={category === tab.value ? "default" : "outline"}
            onClick={() => setCategory(tab.value)}
          >
            {tab.label}
          </Button>
        ))}
      </div>

      <div className="px-11 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
        {isFetched && templates.length === 0 && (
          <Empty className="col-span-2 md:col-span-3 lg:col-span-4 xl:col-span-5">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <LayoutTemplateIcon />
              </EmptyMedia>
              <EmptyTitle>No templates here yet</EmptyTitle>
              <EmptyDescription>
                {category === ALL
                  ? "No published templates are available at the moment."
                  : `No ${templateCategoryLabel(category)} templates yet — try another category.`}
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        )}

        {templates.map((template) => {
          const thumbnail = template.thumbnailAsset as Media | null;
          const thumbnailUrl = thumbnail?.thumbnailURL
            ? `${origin}${thumbnail.thumbnailURL}`
            : "https://placehold.co/384x480.webp?text=No+preview+yet";

          return (
            <div key={template.id} className="flex flex-col">
              <div className="rounded-lg overflow-hidden border">
                <AspectRatio
                  ratio={4 / 3}
                  className="bg-muted dark:bg-muted-foreground"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    className="object-contain size-full"
                    style={{ backgroundImage: "var(--srg-bg-checker)" }}
                    alt={thumbnail?.alt || template.title}
                    loading="lazy"
                    src={thumbnailUrl}
                  />
                </AspectRatio>
              </div>

              <div className="pt-2 grow">
                <p className="text-sm font-medium">{template.title}</p>
                <Badge variant="secondary" className="mt-1">
                  {templateCategoryLabel(template.category)}
                </Badge>
                {template.description && (
                  <p className="text-muted-foreground mt-1 line-clamp-2 text-xs">
                    {template.description}
                  </p>
                )}
              </div>

              <div className="flex gap-2 pt-2">
                <Button asChild size="sm" className="grow">
                  <Link href={`/invitations/create?template=${template.id}`}>
                    <PlusIcon />
                    Use
                  </Link>
                </Button>
                <Button asChild size="sm" variant="outline">
                  <Link href={`/t/${template.slug}`} target="_blank">
                    Preview
                  </Link>
                </Button>
              </div>
            </div>
          );
        })}
      </div>
    </ListView>
  );
}
