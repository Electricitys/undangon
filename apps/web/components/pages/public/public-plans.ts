import "server-only";
import { serverSideClientSDK } from "@/components/providers/server-side-client-sdk";

/** Mirrors `PublicPlan` in `apps/api/src/collections/Plans/endpoints/plans-public.ts`. */
export type PublicPlan = {
  id: number;
  name: string;
  slug: string;
  tagline: string | null;
  description: string | null;
  audience: string;
  interval: string;
  priceCents: number;
  currency: string;
  badge: string | null;
  isDefault: boolean;
  marketingFeatures: string[];
  features: {
    maxInvitations: number | null;
    maxTemplates: number | null;
    storageMb: number | null;
    seats: number;
    removeWatermark: boolean;
    marketplaceAccess: boolean;
    canSellTemplates: boolean;
  };
};

/**
 * The price list for the marketing pages, with no credentials — the same shape
 * as `fetchPublicDoc`, and for the same reason: `/pricing` and `/welcome` render
 * logged-out and must not borrow a service API key to read their own copy.
 *
 * Returns `[]` on any failure. A pricing section that renders nothing is a bad
 * afternoon; a landing page that 500s because the API blinked is worse.
 */
export const fetchPublicPlans = async (): Promise<PublicPlan[]> => {
  try {
    const res = await serverSideClientSDK().request({
      method: "GET",
      path: "/plans/public",
      // The price list changes about monthly, and `/pricing` plus `/welcome` are
      // the two most-hit pages in the product — refetching per render spends a
      // request and a query on data that is almost always identical.
      init: { next: { revalidate: 300 } },
    });
    if (!res.ok) return [];
    const body = (await res.json()) as { docs?: PublicPlan[] };
    return body.docs ?? [];
  } catch {
    return [];
  }
};
