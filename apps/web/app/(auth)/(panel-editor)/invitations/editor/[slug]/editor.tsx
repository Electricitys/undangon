import { FC, useCallback, useMemo } from "react";
import { Editor } from "@/components/pages/editor/editor";
import { Editor as GEditor, ProjectData } from "grapesjs";
import {
  Invitation,
  Media,
  Template,
} from "@/components/providers/payload-types";
import {
  useApiUrl,
  useCreate,
  useCustomMutation,
  useDelete,
} from "@refinedev/core";
import { useRouter } from "next/navigation";
import { generateId } from "@repo/ui/lib/generate-id";
import { AssetType } from "@/components/pages/editor/asset-manager";
import { htmlToBase64 } from "@/components/hooks/html-to-base64";
import { toast } from "sonner";

type EditorWrapperProps = {
  invitation: Invitation;
  assets: Media[];
};

const defaultValue = [
  {
    name: "Home page",
    component: `<section class="p-2"><h1>Start to styling, double click me to edit</h1></section>`,
  },
];

const defaultDataSource = [
  {
    id: "globalData",
    records: [
      {
        id: "color-primary",
        type: "color",
        value: "New Value",
        defaultValue: "",
        placeholder: "",
      },
    ],
  },
];

export const EditorWrapper: FC<EditorWrapperProps> = ({
  invitation,
  assets,
}) => {
  const route = useRouter();
  const apiUrl = useApiUrl();
  const initialData = useMemo(() => {
    const templateAssets: Media[] = (invitation.assets as Media[]) || [];
    const data: ProjectData =
      (invitation.data as ProjectData) ||
      ({
        assets: [],
        pages: defaultValue,
      } as ProjectData);

    data.pages = (invitation.data as ProjectData)?.pages || defaultValue;

    data.assets = [
      ...templateAssets.map(
        ({ id, alt, url, thumbnailURL }: Media): AssetType => ({
          assetId: id,
          src: url as string,
          alt,
          thumbnail: thumbnailURL!,
          category: "project-assets",
        }),
      ),
      ...assets.map(
        ({ id, alt, url, thumbnailURL }): AssetType => ({
          assetId: id,
          src: url as string,
          alt,
          thumbnail: thumbnailURL!,
          category: "user-assets",
        }),
      ),
    ];

    data.dataSources =
      (invitation.data as ProjectData)?.dataSources || defaultDataSource;

    return data;
  }, [invitation, assets]);

  const { mutate: handleCustomMutate } = useCustomMutation();
  const { mutate: handleCreate } = useCreate();
  const { mutate: handleDelete } = useDelete();

  const handleSave = useCallback(
    async (projectData: ProjectData, editor: GEditor) => {
      if (!invitation) return null;
      const el = editor.getContainer();
      const html = (
        el?.getElementsByClassName("gjs-frame")[0] as HTMLIFrameElement
      ).contentDocument?.body as HTMLBodyElement;
      if (!el) return null;

      const fileBase64 = await htmlToBase64(html, {
        filename: `${invitation?.slug}_thumbnail_${generateId()}.jpeg`,
        mime: "image/jpeg",
      });

      const assets = (projectData.assets as AssetType[])
        .filter(({ category }) => category === "project-assets")
        .map(({ assetId }) => {
          return assetId;
        });

      return await new Promise<Template | null>((resolve, reject) => {
        console.log("SETTLED", projectData);

        delete projectData.assets;

        handleCustomMutate(
          {
            method: "patch",
            url: `/invitations/update-template/${invitation.id}`,
            values: {
              assets,
              data: projectData,
              thumbnailAsset: fileBase64,
            },
          },
          {
            onSettled: (data) => {
              const template = data?.data as Template;
              toast.success("Success", {
                richColors: true,
                description: `Template \`${template.title}\` was saved.`,
              });
              resolve(data?.data as Template);
            },
            onError: reject,
          },
        );
      });
    },
    [invitation],
  );

  const handleExit = async (editor: GEditor) => {
    try {
      await handleSave(editor.getProjectData(), editor);
    } catch (err) {
      console.log("ERR", err);
    }
    route.replace(`/invitation/edit/${invitation.id}`);
  };

  const handleAssetUpload = async (
    files: File[],
  ): Promise<AssetType[] | undefined> => {
    if (!invitation) return;

    const url = new URL(apiUrl);
    const result: AssetType[] = [];
    for (const file of files) {
      const filename = `${invitation?.slug}_asset_${generateId()}.png`;
      const res = await new Promise<Media>((resolve, reject) =>
        handleCreate(
          {
            resource: "media",
            values: {
              _file: file,
              filename,
              alt: `asset_${invitation?.slug}`,
              tags: ["user", "user-asset", "template-asset"],
            },
          },
          {
            onSettled: (response) => {
              resolve(response?.data as Media);
            },
            onError: reject,
          },
        ),
      );
      if (res.url) {
        result.push({
          assetId: res.id,
          src: `${url.origin}${res.url}`,
          alt: res.alt,
          thumbnail: res.thumbnailURL!,
          category: "project-assets",
        });
      }
    }
    return result;
  };

  const handleAssetRemove = async (id: string | number) => {
    await new Promise((resolve, reject) =>
      handleDelete(
        { resource: "media", id: id },
        { onSettled: resolve, onError: reject },
      ),
    );
  };

  return (
    <Editor
      onSave={handleSave}
      onExit={handleExit}
      initialData={initialData}
      assetManager={{
        onUpload: handleAssetUpload,
        onRemove: handleAssetRemove,
      }}
    />
  );
};
