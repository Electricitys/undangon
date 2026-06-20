import { ReactElement } from "react";
import { serverDataProvider } from "@/components/providers/server-side-data-provider";
import { notFound } from "next/navigation";
import grapesjs, { ProjectData } from "grapesjs";
import { Invitation } from "@/components/providers/payload-types";
import { GjsPluginCanvasFullSize } from "@/components/pages/editor/plugins/canvas-full-size";
import { GjsPluginSectionBlock } from "@/components/pages/editor/plugins/section-block/plugin";
import { GjsPluginBasicBlocks } from "@/components/pages/editor/plugins/basic-blocks";
import GjsPluginBlockBasic from "grapesjs-blocks-basic";
import { serverSideClientSDK } from "@/components/providers/server-side-client-sdk";
import { createClient } from "@/components/pages/public/createClient";
import GjsDataSourcePlugin from "@/components/pages/editor/plugins/data-source-plugin";
import { GjsPluginCoverBlock } from "@/components/pages/editor/plugins/cover-block";

export const dynamic = "force-dynamic";
export const revalidate = 120;

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};
export async function generateMetadata(
  { params }: Props,
  // parent: ResolvingMetadata
) {
  const { slug } = await params;
  const { client } = await createClient();
  const res = await client.getOne<Invitation>({
    resource: "invitations",
    id: 0,
    meta: {
      slug,
    },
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
    description: `This is the preview of ${data.title} invitation`,
  };
}

export default async function InvitationPreviewPage({
  params,
}: Props): Promise<ReactElement> {
  const { slug } = await params;
  const { client } = await createClient();
  const res = await client.getOne<Invitation>({
    resource: "templates",
    id: 0,
    meta: {
      slug,
    },
  });

  console.log(res);

  if (!res.data) {
    notFound();
  }

  const editor = grapesjs.init({
    projectData: res.data.data as ProjectData,
    headless: true,
    plugins: [GjsDataSourcePlugin, GjsPluginCoverBlock],
  });

  const html = editor.getHtml({
    asDocument: false,
    tag: "div",
    keepInlineStyle: true,
  });

  const css = editor.getCss({
    keepUnusedStyles: true,
  });

  const completeHTML = `<style>${css}</style>${html}`;

  return (
    <div
      data-env="production"
      dangerouslySetInnerHTML={{ __html: completeHTML }}
    >
      {/* <GenerateContent data={{}} /> */}
    </div>
  );
}
