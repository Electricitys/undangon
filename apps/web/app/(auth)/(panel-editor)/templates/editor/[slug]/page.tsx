"use client";

import { ReactElement, useCallback, useEffect } from "react";
import { Editor } from "@/components/pages/editor/editor";
import { AssetManagerConfig, Editor as GEditor, ProjectData } from "grapesjs";
import { Template } from "@/components/providers/payload-types";
import { useApiUrl, useCreate, useShow, useUpdate } from "@refinedev/core";
import { useParams, useRouter } from "next/navigation";
import { LoadingOverlay } from "@/components/refine-ui/layout/loading-overlay";
import { useTheme } from "@/components/refine-ui/theme/theme-provider";
import html2canvas from "html2canvas-pro";
import { generateId } from "@repo/ui/lib/generate-id";
import { clientSDK } from "@/components/providers/client-sdk";

const client = clientSDK;

export default function EditorPage(): ReactElement {
  const theme = useTheme();
  const params = useParams();
  const route = useRouter();
  const apiUrl = useApiUrl();
  const {
    result: template,
    query: { isLoading, error },
  } = useShow<Template>({
    resource: "templates",
    id: 0,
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

  const assetManagerConfig: AssetManagerConfig = {
    upload: `${apiUrl}media/`,
    async customFetch(url, options) {
      console.log(url, options);
      const form = options.body as FormData;
      const file = form.get("files[]") as File;
      const res = await new Promise((resolve) => {
        handleUploadImage(
          {
            values: {
              _file: file,
              filename: "coba",
              alt: "aslkasndkj",
            },
          },
          {
            onSettled(props) {
              resolve({ data: props } as any);
            },
          }
        );
      });
      console.log(res);
    },
  };

  if (error) return <div>Something error</div>;

  return (
    <div className="fixed inset-0">
      <LoadingOverlay loading={isLoading}>
        {template && (
          <Editor
            onSave={handleSave}
            onExit={handleExit}
            initialData={template.data as ProjectData}
            // options={{
            //   assetManager: assetManagerConfig,
            // }}
          />
        )}
      </LoadingOverlay>
    </div>
  );
}
