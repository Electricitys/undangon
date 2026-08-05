import { ReactElement } from "react";
import { fetchPublicDoc } from "@/components/pages/public/public-doc";
import { renderPublicProject } from "@/components/pages/public/render-public-project";

export const dynamic = "force-dynamic";
export const revalidate = 120;

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};

export async function generateMetadata({ params }: Props) {
  const { slug } = await params;
  const doc = await fetchPublicDoc("invitations", slug);
  if (!doc) {
    return { title: "Not Found", description: "No invitation found" };
  }
  return {
    title: `${doc.title} - Undangon`,
    description: doc.description || `You are invited to ${doc.title}`,
  };
}

export default async function InvitationPage({
  params,
}: Props): Promise<ReactElement> {
  const { slug } = await params;
  return renderPublicProject({
    resource: "invitations",
    slug,
    env: "production",
  });
}
