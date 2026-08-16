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
  /**
   * Invitations only, and derived: the chosen cover or the canvas snapshot,
   * flattened to a relative path by the API. Feeds `og:image` — see the note in
   * `utils/public-doc-handler.ts` on why the raw upload is not exposed.
   */
  shareImageUrl?: string | null;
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

/**
 * The guest a `?to=CODE` link is addressed to.
 *
 * Whitelisted server-side to the handful of fields the page renders — no phone,
 * no email, no team. A leaked link exposes the one person it was written for.
 */
export type PublicGuest = {
  code: string;
  name: string;
  salutation?: string | null;
  seats?: number | null;
  rsvp?: {
    status?: string | null;
    partySize?: number | null;
    message?: string | null;
    respondedAt?: string | null;
  } | null;
};

/**
 * Resolves the addressed guest for a published invitation, anonymously.
 *
 * Returns null for every kind of miss — unknown code, a code belonging to a
 * different invitation, an unpublished page — because the endpoint answers 404
 * to all three and the page must degrade to the generic invitation rather than
 * error. Somebody forwarding their link to a friend is the common case, and that
 * friend should still see the invitation.
 */
export const fetchPublicGuest = async (
  slug: string,
  code: string,
): Promise<PublicGuest | null> => {
  try {
    const res = await serverSideClientSDK().request({
      method: "GET",
      path: `/invitations/public/${encodeURIComponent(slug)}/guest/${encodeURIComponent(code)}`,
    });

    if (!res.ok) return null;
    return (await res.json()) as PublicGuest;
  } catch {
    return null;
  }
};
