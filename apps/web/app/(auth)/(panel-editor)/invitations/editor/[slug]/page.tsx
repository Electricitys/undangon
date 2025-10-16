"use client";

import { ReactElement, useCallback } from "react";
import { Editor } from "@/components/pages/editor/editor";
import { AssetAddInput, Editor as GEditor, ProjectData } from "grapesjs";
import { Invitation } from "@/components/providers/payload-types";
import { useApiUrl, useCreate, useShow, useUpdate } from "@refinedev/core";
import { useParams, useRouter } from "next/navigation";
import { LoadingOverlay } from "@/components/refine-ui/layout/loading-overlay";
import html2canvas from "html2canvas-pro";
import { generateId } from "@repo/ui/lib/generate-id";
import { clientSDK } from "@/components/providers/client-sdk";
import { useLocalStorage } from "@/components/hooks/use-local-storage";
import { toast } from "sonner";

const client = clientSDK;

export default function EditorPage(): ReactElement {
  const params = useParams();
  const route = useRouter();
  const apiUrl = useApiUrl();
  const [token] = useLocalStorage("undangon-token", "");
  const {
    result: invitation,
    query: { isLoading, error },
  } = useShow<Invitation>({
    resource: "invitations",
    id: 0,
    meta: {
      slug: params.slug as string,
    },
  });

  const { mutate: handleUpdate } = useUpdate({
    resource: "invitations",
  });

  const { mutate: handleUploadImage } = useCreate({
    resource: "media",
  });

  const handleSave = useCallback(
    async (data: ProjectData, editor: GEditor) => {
      console.log(invitation);
      const el = editor.getContainer();
      const html = (
        el?.getElementsByClassName("gjs-frame")[0] as HTMLIFrameElement
      ).contentDocument?.body as HTMLBodyElement;
      if (!el) return;
      const canvas = await html2canvas(html, { useCORS: true });
      const blob: Blob = await new Promise((resolve) =>
        canvas.toBlob((b) => resolve(b as Blob), "image/png")
      );
      const filename = `${invitation?.slug}_thumbnail_${generateId()}.png`;
      const file = new File([blob], filename, {
        type: "image/png",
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
              id: invitation?.id,
              values: {
                data,
                thumbnailAsset: thumbnailAsset.id,
              },
            });
          },
        }
      );
    },
    [invitation]
  );

  const handleExit = () => {
    route.back();
  };

  const handleAssetUpload = async (
    files: File[]
  ): Promise<AssetAddInput[] | undefined> => {
    if (!invitation) return;
    const url = new URL(apiUrl);
    const result = [];
    for (let file of files) {
      const filename = `${invitation?.slug}_assets_${generateId()}.png`;
      const res = await client.create(
        {
          collection: "media",
          data: {
            filename,
            alt: `${invitation?.title}`,
          },
          file,
        },
        { headers: { Authorization: `JWT ${token}` } }
      );
      if (res.url) {
        result.push({ assetId: res.id, src: `${url.origin}${res.url}` });
      }
    }
    return result;
  };

  const handleAssetRemove = async (id: string | number) => {
    toast.promise(
      async () =>
        await client.delete(
          {
            collection: "media",
            id: id,
          },
          { headers: { Authorization: `JWT ${token}` } }
        ),
      {
        loading: "Removing asset...",
        success: "progress",
        error: "Error while removing asset",
      }
    );
  };

  if (error) return <div>Something error</div>;

  return (
    <div className="fixed inset-0">
      <LoadingOverlay loading={isLoading}>
        {invitation && (
          <Editor
            onSave={handleSave}
            onExit={handleExit}
            initialData={invitation.data as ProjectData}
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
