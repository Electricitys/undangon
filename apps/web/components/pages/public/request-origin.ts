import "server-only";
import { headers } from "next/headers";
import { SITE_URL } from "@/components/pages/legal/legal-meta";

/**
 * The origin the current request actually arrived on.
 *
 * Used to build a guest's personalised link (`<origin>/i/<slug>?to=<code>`), and
 * deliberately **not** `SITE_URL`. That constant is the canonical marketing
 * origin — right for `sitemap.xml` and `robots.txt`, wrong here, because in
 * development it points at `undangon.com` and every link a developer copied out
 * of the composer would open somebody else's site. Deriving from the request
 * means the link a guest is handed is on the host they are already looking at.
 *
 * Falls back to `SITE_URL` only when there is no host header at all, which in
 * practice means a build-time render — a page with no request to speak of.
 *
 * Reading `headers()` opts the caller into dynamic rendering. Every route that
 * uses this is already `force-dynamic`, because a personalised page cannot be
 * cached across guests.
 */
export const requestOrigin = async (): Promise<string> => {
  const h = await headers();

  // `x-forwarded-*` first: behind the Next proxy and any ingress, `host` is the
  // internal address rather than the one the browser typed.
  const host = h.get("x-forwarded-host") ?? h.get("host");
  if (!host) return SITE_URL;

  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
};

/** `<origin>/i/<slug>`, optionally addressed to one guest. */
export const invitationUrl = (
  origin: string,
  slug: string,
  guestCode?: string | null,
): string =>
  guestCode
    ? `${origin}/i/${slug}?to=${encodeURIComponent(guestCode)}`
    : `${origin}/i/${slug}`;
