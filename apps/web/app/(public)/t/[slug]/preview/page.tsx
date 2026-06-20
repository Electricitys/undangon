import { ReactElement } from "react";
import { notFound } from "next/navigation";
import grapesjs, { ProjectData } from "grapesjs";
import { Invitation } from "@/components/providers/payload-types";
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
    plugins: [GjsDataSourcePlugin, GjsPluginCoverBlock],
    // avoidInlineStyle: false,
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
      data-env="preview"
      dangerouslySetInnerHTML={{ __html: completeHTML }}
      suppressHydrationWarning
    >
      {/* <GenerateContent data={{}} /> */}
    </div>
  );
}
