import { ReactElement } from "react";
import { Metadata } from "next";
import { fetchPublicDoc } from "@/components/pages/public/public-doc";
import { renderPublicProject } from "@/components/pages/public/render-public-project";

export const dynamic = "force-dynamic";
export const revalidate = 120;

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const doc = await fetchPublicDoc("templates", slug);
  if (!doc) {
    return { title: "Not Found", description: "No template found" };
  }
  return {
    title: `${doc.title} - Undangon`,
    description: doc.description || `Invitation template: ${doc.title}`,
    keywords: ["digital-invitation", "paperless"],
  };
}

export default async function TemplatePage({
  params,
}: Props): Promise<ReactElement> {
  const { slug } = await params;
  return renderPublicProject({
    resource: "templates",
    slug,
    env: "production",
  });
}
