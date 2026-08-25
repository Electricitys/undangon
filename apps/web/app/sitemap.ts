import type { MetadataRoute } from "next";
import { LEGAL_DOCUMENTS } from "@/components/pages/legal/documents";
import { SITE_URL } from "@/components/pages/legal/legal-meta";
import {
  fetchMarketplace,
  type MarketplaceListing,
} from "@/components/pages/public/marketplace-data";
import { listingHref } from "@/components/pages/marketplace/listing-card";

/**
 * The stable public surface, plus every listed template, block and pack.
 *
 * Published invitations (`/i/[slug]`) are still deliberately excluded: they are
 * unlisted pages holding someone's guest list, and enumerating them here would
 * invite exactly the indexing the privacy policy warns about.
 *
 * Marketplace listings are the opposite case — a shop window nobody can find is
 * not a shop — so they are included, and only ever the rows the marketplace
 * endpoints already serve anonymously (listed *and* public). `/t/[slug]` stays out:
 * it is the raw render of the same template, so indexing it would compete with the
 * listing page for the same content. Blocks have no equivalent raw route at all.
 */
/**
 * Rendered per request, not at build time.
 *
 * `SITE_URL` is a runtime variable now. Without this export App Router
 * prerenders this route during `next build`, which would freeze whatever value
 * the build environment happened to have into a static file — the exact failure
 * that moving it out of `NEXT_PUBLIC_*` was meant to end.
 *
 * It also removes a build-time dependency on the API: the marketplace
 * fetches below used to have to succeed during `next build`.
 */
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const marketing = [
    { path: "/welcome", priority: 1, changeFrequency: "weekly" as const },
    { path: "/marketplace", priority: 0.9, changeFrequency: "daily" as const },
    {
      path: "/marketplace?type=blocks",
      priority: 0.8,
      changeFrequency: "daily" as const,
    },
    {
      path: "/marketplace?type=packs",
      priority: 0.7,
      changeFrequency: "daily" as const,
    },
    { path: "/pricing", priority: 0.8, changeFrequency: "monthly" as const },
    { path: "/legal", priority: 0.5, changeFrequency: "monthly" as const },
  ];

  const legal = LEGAL_DOCUMENTS.map((doc) => ({
    path: `/${doc.slug}`,
    priority: 0.3,
    changeFrequency: "yearly" as const,
  }));

  const lastModified = new Date();

  const staticEntries = [...marketing, ...legal].map(
    ({ path, priority, changeFrequency }) => ({
      url: `${SITE_URL}${path}`,
      lastModified,
      changeFrequency,
      priority,
    }),
  );

  // One page of listings *per kind*. Capped rather than paged through: a sitemap
  // that fans out into dozens of API calls fails slowly and silently, and
  // `fetchMarketplace` already returns an empty page instead of throwing.
  // Revisit with a paged sitemap index if the catalog outgrows this.
  const pages = await Promise.all([
    fetchMarketplace({ kind: "template", page: 1 }),
    fetchMarketplace({ kind: "block", page: 1 }),
    fetchMarketplace({ kind: "block-pack", page: 1 }),
  ]);

  const listings = pages
    .flatMap((page) => page.docs)
    .filter((listing: MarketplaceListing) => listing.slug)
    .map((listing: MarketplaceListing) => ({
      url: `${SITE_URL}${listingHref(listing)}`,
      lastModified: listing.updatedAt ? new Date(listing.updatedAt) : lastModified,
      changeFrequency: "weekly" as const,
      priority: 0.7,
    }));

  return [...staticEntries, ...listings];
}
