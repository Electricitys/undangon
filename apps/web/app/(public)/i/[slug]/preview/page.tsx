import { ReactElement } from "react";
import { renderPublicProject } from "@/components/pages/public/render-public-project";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};

// Previews can show unpublished work, so the title stays deliberately generic —
// metadata must not disclose anything about a draft to an unauthenticated
// crawler. The render itself is gated on the viewer's session.
export const metadata = {
  title: "Preview - Undangon",
  robots: { index: false, follow: false },
};

export default async function InvitationPreviewPage({
  params,
  searchParams,
}: Props): Promise<ReactElement> {
  const { slug } = await params;
  const to = (await searchParams).to;

  return renderPublicProject({
    resource: "invitations",
    slug,
    env: "preview",
    // Preview honours `?to=` as well, so a host can check what one guest will
    // actually see. It resolves only once the invitation is published — the
    // guest endpoint 404s on a draft — which is the honest behaviour: before
    // publishing, there is no page for that link to point at. Keeping the
    // parameter working here preserves the invariant that preview and production
    // differ only by `data-env`.
    guestCode: Array.isArray(to) ? (to[0] ?? null) : to || null,
  });
}
