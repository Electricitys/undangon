import "server-only";
import { serverSideClientSDK } from "@/components/providers/server-side-client-sdk";

/**
 * Mirrors `MarketplaceListing` in
 * `apps/api/src/collections/Templates/endpoints/marketplace-projection.ts`.
 * Note what is absent: the project JSON, and any team id.
 */
export type MarketplaceListing = {
  id: number;
  title: string;
  slug: string | null;
  description: string | null;
  category: string;
  /** Relative upload path — prefix with the request origin. */
  thumbnailUrl: string | null;
  model: "free" | "included" | "exclusive" | string;
  priceCents: number;
  currency: string;
  listedAt: string | null;
  updatedAt: string | null;
  designer: { displayName: string } | null;
};

export type MarketplacePage = {
  docs: MarketplaceListing[];
  totalDocs: number;
  totalPages: number;
  page: number;
  limit: number;
  hasNextPage: boolean;
};

const EMPTY: MarketplacePage = {
  docs: [],
  totalDocs: 0,
  totalPages: 0,
  page: 1,
  limit: 24,
  hasNextPage: false,
};

export type MarketplaceQuery = {
  category?: string;
  model?: string;
  search?: string;
  sort?: string;
  page?: number;
};

/**
 * Browses the marketplace with no credentials, the same way `fetchPublicPlans`
 * reads the price list.
 *
 * Cached for a minute: a listing changes when an operator approves one, not per
 * visitor, and this is the page a shared link lands on. Failure returns an empty
 * page rather than throwing — an empty shop is recoverable, a 500 on the most
 * linkable page in the product is not.
 */
export const fetchMarketplace = async (
  query: MarketplaceQuery = {},
): Promise<MarketplacePage> => {
  const params = new URLSearchParams();
  if (query.category && query.category !== "all") params.set("category", query.category);
  if (query.model && query.model !== "all") params.set("model", query.model);
  if (query.search) params.set("search", query.search);
  if (query.sort) params.set("sort", query.sort);
  if (query.page && query.page > 1) params.set("page", String(query.page));

  const qs = params.toString();

  try {
    const res = await serverSideClientSDK().request({
      method: "GET",
      path: `/templates/marketplace${qs ? `?${qs}` : ""}`,
      init: { next: { revalidate: 60 } },
    });
    if (!res.ok) return EMPTY;
    return (await res.json()) as MarketplacePage;
  } catch {
    return EMPTY;
  }
};

/** One listing by slug, or null when it is not for sale (or does not exist). */
export const fetchMarketplaceListing = async (
  slug: string,
): Promise<MarketplaceListing | null> => {
  try {
    const res = await serverSideClientSDK().request({
      method: "GET",
      path: `/templates/marketplace/${encodeURIComponent(slug)}`,
      init: { next: { revalidate: 60 } },
    });
    if (!res.ok) return null;
    return (await res.json()) as MarketplaceListing;
  } catch {
    return null;
  }
};
