import type { MetadataRoute } from "next";
import { LEGAL_DOCUMENTS } from "@/components/pages/legal/documents";
import { SITE_URL } from "@/components/pages/legal/legal-meta";

/**
 * Only the stable public marketing and legal surface. Published invitations
 * (`/i/[slug]`) are deliberately excluded: they are unlisted pages holding
 * someone's guest list, and enumerating them in a sitemap would invite the
 * indexing that the privacy policy warns about.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const marketing = [
    { path: "/welcome", priority: 1, changeFrequency: "weekly" as const },
    { path: "/pricing", priority: 0.8, changeFrequency: "monthly" as const },
    { path: "/legal", priority: 0.5, changeFrequency: "monthly" as const },
  ];

  const legal = LEGAL_DOCUMENTS.map((doc) => ({
    path: `/${doc.slug}`,
    priority: 0.3,
    changeFrequency: "yearly" as const,
  }));

  const lastModified = new Date();

  return [...marketing, ...legal].map(
    ({ path, priority, changeFrequency }) => ({
      url: `${SITE_URL}${path}`,
      lastModified,
      changeFrequency,
      priority,
    }),
  );
}
