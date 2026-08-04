import { EditorPage } from "@/components/pages/editor/editor-page";

export default async function TemplateEditorPage(props: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await props.params;
  return <EditorPage resource="templates" slug={slug} />;
}
