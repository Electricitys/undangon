import { ReactElement } from "react";
import { Template } from "@/components/providers/payload-types";
import { createClient } from "@/components/pages/public/createClient";
import { renderPublicProject } from "@/components/pages/public/render-public-project";

export const dynamic = "force-dynamic";
export const revalidate = 120;

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};

export async function generateMetadata({ params }: Props) {
  const { slug } = await params;
  const { client } = await createClient();
  const res = await client.getOne<Template>({
    resource: "templates",
    id: 0,
    meta: { slug },
  });
  const data = res.data;
  if (!data) {
    return {
      title: "Not Found - Preview",
      description: "No template found",
    };
  }
  return {
    title: `Preview: ${data.title} - Undangon`,
    description: `This is the preview of ${data.title} template`,
  };
}

export default async function TemplatePreviewPage({
  params,
}: Props): Promise<ReactElement> {
  const { slug } = await params;
  return renderPublicProject({ resource: "templates", slug, env: "preview" });
}
