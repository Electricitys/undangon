import { ReactElement } from "react";
import { renderPublicProject } from "@/components/pages/public/render-public-project";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};

// See the invitation preview page: generic metadata, no indexing, and the render
// is gated on the viewer's session because a draft is private.
export const metadata = {
  title: "Preview - Undangon",
  robots: { index: false, follow: false },
};

export default async function TemplatePreviewPage({
  params,
}: Props): Promise<ReactElement> {
  const { slug } = await params;
  return renderPublicProject({
    resource: "templates",
    slug,
    env: "preview",
  });
}
