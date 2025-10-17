"use client";

import { ReactElement, useCallback, useMemo } from "react";
import { Editor } from "@/components/pages/editor/editor";
import {
  AssetAddInput,
  AssetProps,
  Editor as GEditor,
  ProjectData,
} from "grapesjs";
import { Media, Template } from "@/components/providers/payload-types";
import { useApiUrl, useCreate, useShow, useUpdate } from "@refinedev/core";
import { useParams, useRouter } from "next/navigation";
import { LoadingOverlay } from "@/components/refine-ui/layout/loading-overlay";
import html2canvas from "html2canvas-pro";
import { generateId } from "@repo/ui/lib/generate-id";
import { clientSDK } from "@/components/providers/client-sdk";
import { useLocalStorage } from "@/components/hooks/use-local-storage";

const client = clientSDK;

export default function EditorPage(): ReactElement {
  const params = useParams();
  const route = useRouter();
  const apiUrl = useApiUrl();
  const [token] = useLocalStorage("undangon-token", "");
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

  const initialProjectData = useMemo(() => {
    if (!template) return null;
    const assets = (template.assets || []) as Media[];
    const data = template.data as ProjectData;
    data.assets = [
      ...assets.map(({ id, alt, url }) => {
        return { assetId: id, src: url, alt } as AssetProps;
      }),
    ];
    console.log(data, assets);
    return data as ProjectData;
  }, [template]);

  const { mutate: handleUpdate } = useUpdate({
    resource: "templates",
  });

  const { mutate: handleUploadImage } = useCreate({
    resource: "media",
  });

  const handleSave = useCallback(
    async (data: ProjectData, editor: GEditor) => {
      console.log(data);
      const el = editor.getContainer();
      const html = (
        el?.getElementsByClassName("gjs-frame")[0] as HTMLIFrameElement
      ).contentDocument?.body as HTMLBodyElement;
      if (!el) return;
      const canvas = await html2canvas(html, { useCORS: true });
      const blob: Blob = await new Promise((resolve) =>
        canvas.toBlob((b) => resolve(b as Blob), "image/png")
      );
      const filename = `${template?.slug}_thumbnail_${generateId()}.png`;
      const file = new File([blob], filename, {
        type: "image/png",
      });

      const assets = data.assets.map(({ assetId }: any) => {
        return assetId;
      });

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
                assets,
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

  const handleAssetUpload = async (
    files: File[]
  ): Promise<AssetAddInput[] | undefined> => {
    if (!template) return;

    const url = new URL(apiUrl);
    const result = [];
    for (let file of files) {
      const filename = `${template?.slug}_asset_${generateId()}.png`;
      const res = await client.create(
        {
          collection: "media",
          data: {
            filename,
            alt: `asset_${template?.slug}`,
          },
          file,
        },
        { headers: { Authorization: `JWT ${token}` } }
      );
      if (res.url) {
        result.push({
          assetId: res.id,
          src: `${url.origin}${res.url}`,
          alt: res.alt,
        });
      }
    }
    return result;
  };

  const handleAssetRemove = async (id: string | number) => {
    const res = await client.delete(
      { collection: "media", id: id },
      { headers: { Authorization: `JWT ${token}` } }
    );
  };

  if (error) return <div>Something error</div>;

  return (
    <div className="fixed inset-0">
      <LoadingOverlay loading={isLoading}>
        {template && (
          <Editor
            onSave={handleSave}
            onExit={handleExit}
            initialData={initialProjectData as ProjectData}
            assetManager={{
              onUpload: handleAssetUpload,
              onRemove: handleAssetRemove,
            }}
          />
        )}
      </LoadingOverlay>
    </div>
  );
}
