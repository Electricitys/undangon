"use client";

import { FC, useCallback, useMemo } from "react";
import { Editor } from "@repo/editor";
import { ProjectData } from "@repo/editor/components/Editor/provider";
import { FieldFontPicker } from "@/components/pages/editor/fields/field-font-picker";
import { Media, Template } from "@/components/providers/payload-types";
import { AssetType } from "@/components/pages/editor/asset-manager";
import { PluginFontPicker } from "@/components/pages/editor/plugins/font-picker/index";
import { DEFAULT_EDITOR_PLUGINS } from "@repo/editor/components/Editor/index";
import { useCustomMutation } from "@refinedev/core";
import { useEditor } from "@grapesjs/react";
import { htmlToBase64 } from "@/components/hooks/html-to-base64";
import { generateId } from "@repo/ui/lib/generate-id";
import { toast } from "sonner";
import { type Editor as GjsEditor } from "grapesjs";
import { useRouter } from "next/navigation";

type EditorWrapperProps = {
  template: Template;
  assets: Media[];
};

export const EditorWrapper: FC<EditorWrapperProps> = ({ template, assets }) => {
  const route = useRouter();
  const initialData = useMemo(() => {
    const templateAssets: Media[] = (template.assets as Media[]) || [];
    const templateData = template.data as Partial<ProjectData>;
    const data: ProjectData = {
      title: template.title || "Coba",
      state: templateData.state || "draft",
      assets: [],
      pages: [
        {
          name: "Home page",
          component: `<section class="p-2"><h1>Start to styling, double click me to edit</h1></section>`,
        },
      ],
      dataSources: [
        {
          id: "globalData",
          name: "Global Data",
          records: [
            {
              id: "record-1",
              value: "coba",
            },
          ],
        },
      ],
    } as ProjectData;

    data.pages = templateData?.pages;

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
      ...assets.map(({ id, alt, url, thumbnailURL }): AssetType => ({
        assetId: id,
        src: url as string,
        alt,
        thumbnail: thumbnailURL!,
        category: "user-assets",
      })),
    ];

    data.dataSources = templateData?.dataSources;
    data.fontFamilies = templateData?.fontFamilies;
    data.styles = templateData?.styles;

    return data;
  }, [template, assets]);

  const { mutate: handleCustomMutate } = useCustomMutation();

  const handleSave = useCallback(
    async (projectData: ProjectData, editor: GjsEditor) => {
      if (!template) return;
      const el = editor.getContainer();
      const html = (
        el?.getElementsByClassName("gjs-frame")[0] as HTMLIFrameElement
      ).contentDocument?.body as HTMLBodyElement;
      if (!el) return null;

      const fileBase64 = await htmlToBase64(html, {
        filename: `${template?.slug}_thumbnail_${generateId()}.jpeg`,
        mime: "image/jpeg",
      });

      const assets = (projectData.assets as AssetType[])
        .filter(({ category }) => category === "project-assets")
        .map(({ assetId }: AssetType) => {
          return assetId;
        });

      return await new Promise((resolve, reject) => {
        delete projectData.assets;
        handleCustomMutate(
          {
            method: "patch",
            url: `/templates/update-template/${template.id}`,
            values: {
              assets,
              title: projectData.title,
              data: projectData,
              thumbnailAsset: fileBase64,
            },
          },
          {
            onSettled: (data) => {
              const template = data?.data as Template;
              toast.success("Successfully saved template", {
                richColors: true,
                description: `Template "${template?.slug}" has been saved successfully.`,
              });
              resolve(template);
            },
            onError: reject,
          },
        );
      });
    },
    [template],
  );

  return (
    <Editor
      data={initialData}
      onSave={async (value, editor) => {
        console.log("save", value);
        await handleSave(value, editor);
      }}
      onPublish={async (value, editor) => {
        console.log("publish", value);
        value.state = "production";
        await handleSave(value, editor);
      }}
      onExit={async (data, editor) => {
        console.log("exit", data);
        try {
          await handleSave(data, editor);
        } catch (error) {
          console.error("ERR", error);
        }
        route.replace(`/templates/edit/${template.id}`);
      }}
      styleManager={{
        customField: {
          fontPicker: FieldFontPicker,
        },
      }}
      plugins={[...DEFAULT_EDITOR_PLUGINS, PluginFontPicker]}
    />
  );
};
