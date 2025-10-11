"use client";

import { Template } from "@/components/providers/payload-types";
import { LoadingOverlay } from "@/components/refine-ui/layout/loading-overlay";
import {
  ShowView,
  ShowViewHeader,
} from "@/components/refine-ui/views/show-view";
import { useShow } from "@refinedev/core";
import { Skeleton } from "@repo/ui/components/ui/skeleton";

export default function TemplateShow() {
  const {
    result: user,
    query: { isLoading, error },
  } = useShow<Template>();

  if (!user || error) {
    return (
      <ShowView>
        <ShowViewHeader />
        {/* Error content */}
      </ShowView>
    );
  }

  return (
    <ShowView>
      <ShowViewHeader />
      <LoadingOverlay loading={isLoading}>
        <div className="px-2">
          {user.id}
          {user.title}
          {user.slug}
        </div>
      </LoadingOverlay>
    </ShowView>
  );
}
