import { ReactElement } from "react";
import { Metadata } from "next";
import { Template } from "@/components/providers/payload-types";
import { createClient } from "@/components/pages/public/createClient";
import { renderPublicProject } from "@/components/pages/public/render-public-project";

export const dynamic = "force-dynamic";
export const revalidate = 120;

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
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
      description: "No invitation found",
    };
  }
  return {
    title: `${data.title} - Undangon`,
    description:
      data.description || `This is the preview of ${data.title} invitation`,
    keywords: ["digital-invitation", "paperless"],
  };
}

export default async function TemplatePage({
  params,
}: Props): Promise<ReactElement> {
  const { slug } = await params;
  return renderPublicProject({ resource: "templates", slug, env: "production" });
}
