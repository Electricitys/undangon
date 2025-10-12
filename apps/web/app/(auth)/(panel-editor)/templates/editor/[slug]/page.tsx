"use client";

import { ReactElement, useCallback, useEffect } from "react";
import { Editor } from "@/components/pages/editor/editor";
import { Editor as GEditor, ProjectData } from "grapesjs";
import { Template } from "@/components/providers/payload-types";
import { useCreate, useShow, useUpdate } from "@refinedev/core";
import { useParams, useRouter } from "next/navigation";
import { LoadingOverlay } from "@/components/refine-ui/layout/loading-overlay";
import { useTheme } from "@/components/refine-ui/theme/theme-provider";
import html2canvas from "html2canvas-pro";
import { generateId } from "@repo/ui/lib/generate-id";

export default function EditorPage(): ReactElement {
  const theme = useTheme();
  const params = useParams();
  const route = useRouter();
  const {
    result: template,
    query: { isLoading, error },
  } = useShow<Template>({
    resource: "templates",
    id: "",
    meta: {
      slug: params.slug as string,
    },
  });

  const { mutate: handleUpdate } = useUpdate({
    resource: "templates",
  });

  const { mutate: handleUploadImage } = useCreate({
    resource: "media",
  });

  const handleSave = useCallback(
    async (data: ProjectData, editor: GEditor) => {
      console.log(template);
      const el = editor.getContainer();
      const html = (
        el?.getElementsByClassName("gjs-frame")[0] as HTMLIFrameElement
      ).contentDocument?.body as HTMLBodyElement;
      if (!el) return;
      const canvas = await html2canvas(html);
      const blob: Blob = await new Promise((resolve) =>
        canvas.toBlob((b) => resolve(b as Blob), "image/png")
      );
      const filename = `${template?.slug}_thumbnail_${generateId()}.png`;
      const file = new File([blob], filename, {
        type: "image/png",
      });
      console.log(file);

      handleUploadImage(
        {
          values: {
            _file: file,
            alt: "Thumbnail Image",
            filename,
          },
        },
        {
          async onSettled(thumbnailAsset: any) {
            console.log(thumbnailAsset);
            if (!thumbnailAsset) return;
            await handleUpdate({
              id: template?.id,
              values: {
                data,
                thumbnailAsset: thumbnailAsset.id,
              },
            });
          },
        }
      );
    },
    [template]
  );

  const handleExit = () => {
    route.back();
  };

  useEffect(() => {
    console.log("SET THEME");
    theme.setTheme("light");
  }, []);

  if (error) return <div>Something error</div>;

  return (
    <div className="fixed inset-0">
      <LoadingOverlay loading={isLoading}>
        {template && (
          <Editor
            onSave={handleSave}
            onExit={handleExit}
            initialData={template.data as ProjectData}
          />
        )}
      </LoadingOverlay>
    </div>
  );
}
