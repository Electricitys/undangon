import "server-only";
import { serverSideClientSDK } from "@/components/providers/server-side-client-sdk";

export type PublicResource = "invitations" | "templates";

export type PublicDoc = {
  id: number;
  title?: string | null;
  description?: string | null;
  slug?: string | null;
  data?: unknown;
  /** Invitations only: the customer's content-field answers. */
  contentValues?: unknown;
  /**
   * Invitations only, and **derived rather than stored**: whether the owning
   * team's plan still includes the Undangon badge. Resolved server-side by
   * `resolveWatermark` so the renderer never has to know what a plan is.
   */
  watermark?: boolean;
  updatedAt?: string;
};

/**
 * Fetches the render data for a **published** invitation/template by slug using
 * the API's credential-free public endpoint.
 *
 * Public pages have no user session, and they no longer borrow a service API
 * key — that key's user was an admin, so a leak or SSRF exposed the whole API.
 * Returns null when the document is missing or not published (the endpoint 404s
 * either way, so it never confirms whether a slug exists).
 */
export const fetchPublicDoc = async (
  resource: PublicResource,
  slug: string,
): Promise<PublicDoc | null> => {
  try {
    const res = await serverSideClientSDK().request({
      method: "GET",
      path: `/${resource}/public/${encodeURIComponent(slug)}`,
    });

    if (!res.ok) return null;
    return (await res.json()) as PublicDoc;
  } catch {
    return null;
  }
};
