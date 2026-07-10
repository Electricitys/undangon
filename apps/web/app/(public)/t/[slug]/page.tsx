import { ReactElement } from "react";
import { notFound } from "next/navigation";
import grapesjs, { ProjectData } from "grapesjs";
import { Template } from "@/components/providers/payload-types";
import { createClient } from "@/components/pages/public/createClient";
import GjsDataSourcePlugin from "@/components/pages/editor/plugins/data-source-plugin";
import { GjsPluginCoverBlock } from "@/components/pages/editor/plugins/cover-block";
import { Metadata } from "next";

export const dynamic = "force-dynamic";
export const revalidate = 120;

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};
export async function generateMetadata(
  { params }: Props,
  // parent: ResolvingMetadata
): Promise<Metadata> {
  const { slug } = await params;
  const { client } = await createClient();
  const res = await client.getOne<Template>({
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

export default async function TemplatePreviewPage({
  params,
}: Props): Promise<ReactElement> {
  const { slug } = await params;
  const { client } = await createClient();
  const res = await client.getOne<Template>({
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
