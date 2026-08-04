import { ReactElement } from "react";
import { Invitation } from "@/components/providers/payload-types";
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
  const res = await client.getOne<Invitation>({
    resource: "invitations",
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
    title: `Preview: ${data.title} - Undangon`,
    description: `This is the preview of ${data.title} invitation`,
  };
}

export default async function InvitationPreviewPage({
  params,
}: Props): Promise<ReactElement> {
  const { slug } = await params;
  return renderPublicProject({ resource: "invitations", slug, env: "preview" });
}
