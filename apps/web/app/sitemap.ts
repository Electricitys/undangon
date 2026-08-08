import type { MetadataRoute } from "next";
import { LEGAL_DOCUMENTS } from "@/components/pages/legal/documents";
import { SITE_URL } from "@/components/pages/legal/legal-meta";
import { fetchMarketplace } from "@/components/pages/public/marketplace-data";

/**
 * The stable public surface, plus every listed template.
 *
 * Published invitations (`/i/[slug]`) are still deliberately excluded: they are
 * unlisted pages holding someone's guest list, and enumerating them here would
 * invite exactly the indexing the privacy policy warns about.
 *
 * Marketplace listings are the opposite case — a shop window nobody can find is
 * not a shop — so they are included, and only ever the rows the marketplace
 * endpoint already serves anonymously (listed *and* public). `/t/[slug]` stays out:
 * it is the raw render of the same template, so indexing it would compete with the
 * listing page for the same content.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const marketing = [
    { path: "/welcome", priority: 1, changeFrequency: "weekly" as const },
    { path: "/marketplace", priority: 0.9, changeFrequency: "daily" as const },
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

  // One page of listings. Capped rather than paged through: a sitemap that fans out
  // into dozens of API calls fails slowly and silently, and `fetchMarketplace`
  // already returns an empty page instead of throwing. Revisit with a paged
  // sitemap index if the catalog outgrows this.
  const { docs } = await fetchMarketplace({ page: 1 });

  const listings = docs
    .filter((listing) => listing.slug)
    .map((listing) => ({
      url: `${SITE_URL}/marketplace/${listing.slug}`,
      lastModified: listing.updatedAt ? new Date(listing.updatedAt) : lastModified,
      changeFrequency: "weekly" as const,
      priority: 0.7,
    }));

  return [...staticEntries, ...listings];
}
