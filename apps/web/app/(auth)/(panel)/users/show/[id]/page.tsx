"use client";

import { User } from "@/components/providers/payload-types";
import { LoadingOverlay } from "@/components/refine-ui/layout/loading-overlay";
import {
  ShowView,
  ShowViewHeader,
} from "@/components/refine-ui/views/show-view";
import { useShow } from "@refinedev/core";
import { Skeleton } from "@repo/ui/components/ui/skeleton";

export default function UserShow() {
  const {
    result: user,
    query: { isLoading, error },
  } = useShow<User>();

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
          {user.email}
        </div>
      </LoadingOverlay>
    </ShowView>
  );
}
