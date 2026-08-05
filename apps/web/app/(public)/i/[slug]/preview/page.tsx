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
}: Props): Promise<ReactElement> {
  const { slug } = await params;
  return renderPublicProject({
    resource: "invitations",
    slug,
    env: "preview",
  });
}
