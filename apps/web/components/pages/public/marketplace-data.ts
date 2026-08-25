import "server-only";
import type { ContentFieldDef, ContentLayout } from "@repo/editor/content-fields";
import { serverSideClientSDK } from "@/components/providers/server-side-client-sdk";

/** The three things the shop sells. Mirrors `MARKETPLACE_KINDS` on the API. */
export const MARKETPLACE_KINDS = ["template", "block", "block-pack"] as const;

export type MarketplaceKind = (typeof MARKETPLACE_KINDS)[number];

/** Which endpoint serves each kind. One shop, three feeds. */
const KIND_ENDPOINTS: Record<MarketplaceKind, string> = {
  template: "/templates/marketplace",
  block: "/blocks/marketplace",
  "block-pack": "/block-packs/marketplace",
};

/** The `?type=` value each kind is browsed under. */
export const KIND_PARAMS: Record<string, MarketplaceKind> = {
  templates: "template",
  blocks: "block",
  packs: "block-pack",
};

/** Reverse of {@link KIND_PARAMS}, for building hrefs. */
export const KIND_TO_PARAM: Record<MarketplaceKind, string> = {
  template: "templates",
  block: "blocks",
  "block-pack": "packs",
};

/**
 * Mirrors `MarketplaceListing` in `apps/api/src/marketplace/projection.ts`.
 * Note what is absent: the thing being sold (a template's project JSON, a
 * block's fragment), and any team id.
 *
 * One flat shape across kinds rather than a union, for the reason the API gives:
 * the shop renders one grid of cards, and a card that has to branch on kind
 * before it can read a title is a card that will drift. `category` is
 * template-only, `role` is block-only, `blockCount` is pack-only.
 */
export type MarketplaceListing = {
  id: number;
  kind: MarketplaceKind;
  title: string;
  slug: string | null;
  description: string | null;
  category: string | null;
  role: string | null;
  /** Relative upload path — prefix with the request origin. */
  thumbnailUrl: string | null;
  coverUrl: string | null;
  model: "free" | "included" | "exclusive" | string;
  priceCents: number;
  currency: string;
  listedAt: string | null;
  updatedAt: string | null;
  designer: { displayName: string } | null;
  blockCount: number | null;
};

/** A pack's detail page lists what is inside — that is what is being bought. */
export type MarketplacePackDetail = MarketplaceListing & {
  blocks: MarketplaceListing[];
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
  kind?: MarketplaceKind;
  category?: string;
  role?: string;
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
  const kind: MarketplaceKind = query.kind ?? "template";

  const params = new URLSearchParams();
  // `category` is meaningless on a block feed and `role` on a template one; the
  // API ignores an unknown filter rather than erroring, but sending it anyway
  // would make a shared URL look like it filtered when it did not.
  if (kind === "template" && query.category && query.category !== "all") {
    params.set("category", query.category);
  }
  if (kind === "block" && query.role && query.role !== "all") {
    params.set("role", query.role);
  }
  if (query.model && query.model !== "all") params.set("model", query.model);
  if (query.search) params.set("search", query.search);
  if (query.sort) params.set("sort", query.sort);
  if (query.page && query.page > 1) params.set("page", String(query.page));

  const qs = params.toString();

  try {
    const res = await serverSideClientSDK().request({
      method: "GET",
      path: `${KIND_ENDPOINTS[kind]}${qs ? `?${qs}` : ""}`,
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
  kind: MarketplaceKind = "template",
): Promise<MarketplaceListing | null> => {
  try {
    const res = await serverSideClientSDK().request({
      method: "GET",
      path: `${KIND_ENDPOINTS[kind]}/${encodeURIComponent(slug)}`,
      init: { next: { revalidate: 60 } },
    });
    if (!res.ok) return null;
    return (await res.json()) as MarketplaceListing;
  } catch {
    return null;
  }
};

/** A pack, with its members. */
export const fetchMarketplacePack = async (
  slug: string,
): Promise<MarketplacePackDetail | null> =>
  (await fetchMarketplaceListing(slug, "block-pack")) as MarketplacePackDetail | null;

/**
 * What `GET /templates/marketplace/:slug/content-fields` returns: the field
 * *declarations* and the designer's form layout — never the project JSON. This
 * is what the anonymous onboarding form (`/start/[slug]`) renders from.
 */
export type MarketplaceContentFields = {
  id: number;
  slug: string | null;
  title: string;
  model: MarketplaceListing["model"];
  fields: ContentFieldDef[];
  layout: ContentLayout;
};

/** A listed template's content-field declarations, or null when not listed. */
export const fetchMarketplaceContentFields = async (
  slug: string,
): Promise<MarketplaceContentFields | null> => {
  try {
    const res = await serverSideClientSDK().request({
      method: "GET",
      path: `/templates/marketplace/${encodeURIComponent(slug)}/content-fields`,
      init: { next: { revalidate: 60 } },
    });
    if (!res.ok) return null;
    return (await res.json()) as MarketplaceContentFields;
  } catch {
    return null;
  }
};
