import type { MetadataRoute } from "next";
import { SITE_URL } from "@/components/pages/legal/legal-meta";

/**
 * Published invitations at `/i/[slug]` are unlisted, not secret — the privacy
 * policy says so plainly. Disallowing them here is the one lever we do control:
 * it keeps well-behaved crawlers from turning "anyone with the link" into
 * "anyone who searches for the venue name".
 */
/**
 * Rendered per request, not at build time.
 *
 * `SITE_URL` is a runtime variable now. Without this export App Router
 * prerenders this route during `next build`, which would freeze whatever value
 * the build environment happened to have into a static file — the exact failure
 * that moving it out of `NEXT_PUBLIC_*` was meant to end.
 */
export const dynamic = "force-dynamic";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/i/", // published invitations — unlisted by design
          "/t/", // template preview pages
          "/start/", // the onboarding funnel step — /marketplace is the indexable face
          // The door. Its URL *is* the usher's credential, and the page names
          // the event — indexing it would publish both.
          "/checkin/",
          "/join/", // team share links, same reasoning
          "/api/",
          "/dashboard",
          "/invitations",
          "/templates",
          "/catalog", // the signed-in browse surface; /marketplace is the public one
          "/media",
          "/teams",
          "/settings",
          "/account",
          "/billing",
          "/users",
          "/admin", // operator surfaces: order queue, subscription grants
          "/testing-editor",
        ],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
