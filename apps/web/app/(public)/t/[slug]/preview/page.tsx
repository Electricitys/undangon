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
import { GjsPluginCoverBlock } from "@/components/pages/editor/plugins/cover-block";

export const dynamic = "force-dynamic";
export const revalidate = 120;

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};

const createClient = async () => {
  const settings = await serverSideClientSDK().findGlobal({
    slug: "settings-global",
  });

  const client = serverDataProvider({
    token: settings.privateApiKey,
  });
  return { settings, client };
};

export async function generateMetadata(
  { params }: Props,
  // parent: ResolvingMetadata
) {
  const { slug } = await params;
  const { client } = await createClient();
  const res = await client.getOne<Invitation>({
    resource: "templates",
    id: 0,
    meta: {
      slug,
    },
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

  const { client } = await createClient();

  const res = await client.getOne<Invitation>({
    resource: "templates",
    id: 0,
    meta: {
      slug,
    },
  });

  if (!res.data) {
    notFound();
  }

  const editor = grapesjs.init({
    projectData: res.data.data as ProjectData,
    headless: true,
    plugins: [
      GjsPluginCanvasFullSize,
      GjsPluginBlockBasic,
      GjsPluginBasicBlocks,
      GjsPluginCoverBlock,
      GjsPluginSectionBlock,
    ],
  });

  const html = editor.getHtml({
    asDocument: false,
    tag: "div",
    keepInlineStyle: true,
  });

  // console.log(html);

  return (
    <div
      data-env="preview"
      dangerouslySetInnerHTML={{ __html: html }}
      suppressHydrationWarning
    >
      {/* <GenerateContent data={{}} /> */}
    </div>
  );
}
