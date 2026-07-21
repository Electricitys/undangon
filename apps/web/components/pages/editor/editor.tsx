"use client";

import { FC, useMemo } from "react";
import { Editor } from "@repo/editor";
import { ProjectData } from "@repo/editor/components/Editor/provider";
import { FieldFontPicker } from "@/components/pages/editor/fields/field-font-picker";
import { Media } from "@/components/providers/payload-types";
import { AssetType } from "@/components/pages/editor/asset-manager";
import { PluginFontPicker } from "@/components/pages/editor/plugins/font-picker/index";
import { DEFAULT_EDITOR_PLUGINS } from "@repo/editor/components/Editor/index";
import { htmlToBase64 } from "@/components/hooks/html-to-base64";
import { generateId } from "@repo/ui/lib/generate-id";
import { type Editor as GjsEditor } from "grapesjs";
import { PluginAssetManager } from "./plugins/asset-manager";

export type EditorSaveResult = {
  previewImage: string;
  projectData: ProjectData;
  projectAssets: any[];
};

type EditorWrapperProps = {
  title: string;
  slug: string;
  projectData: Partial<ProjectData>;
  publicAssets: Media[];
  userAssets: Media[];

  onSave: (value: EditorSaveResult) => Promise<void>;
  onPublish: (value: EditorSaveResult) => Promise<void>;
  onExit: (value: EditorSaveResult | null) => Promise<void>;
  onPreview: () => void;
};

const plugins = [
  ...DEFAULT_EDITOR_PLUGINS,
  PluginFontPicker,
  PluginAssetManager,
];

const styleManager = {
  customField: {
    fontPicker: FieldFontPicker,
  },
};

export const UserEditor: FC<EditorWrapperProps> = ({
  onSave,
  onPublish,
  onExit,
  onPreview,

  title,
  slug,
  projectData,
  publicAssets,
  userAssets,
}) => {
  const initialData = useMemo(() => {
    const templateData = projectData as Partial<ProjectData>;
    const data: ProjectData = {
      title: title || "Coba",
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
              name: "coba",
            },
          ],
          schema: {
            id: { type: "string" },
            name: { type: "string" },
          },
        },
      ],
    } as ProjectData;

    data.pages = templateData?.pages || data.pages;

    data.assets = [
      ...publicAssets.map(
        ({ id, alt, url, thumbnailURL }: Media): AssetType => ({
          assetId: id,
          src: url as string,
          alt,
          thumbnail: thumbnailURL!,
          category: "public-assets",
        }),
      ),
      ...userAssets.map(({ id, alt, url, thumbnailURL }): AssetType => ({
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
  }, [publicAssets, userAssets]);

  const handleSave = async (value: ProjectData, editor: GjsEditor) => {
    const el = editor.getContainer();
    const html = (
      el?.getElementsByClassName("gjs-frame")[0] as HTMLIFrameElement
    ).contentDocument?.body as HTMLBodyElement;
    if (!el) return null;

    const fileBase64 = await htmlToBase64(html, {
      filename: `${slug}_thumbnail_${generateId()}.jpeg`,
      mime: "image/jpeg",
    });

    const assets = [...publicAssets, ...userAssets].map(
      ({ id, alt, url, thumbnailURL }) => ({
        assetId: id,
        src: url as string,
        alt,
        thumbnail: thumbnailURL!,
        category: "user-assets",
      }),
    );

    delete value.assets;

    const result: EditorSaveResult = {
      projectData: value,
      previewImage: fileBase64,
      projectAssets: assets,
    };
    await onSave(result);
    return result;
  };

  const handlePreview = () => {
    onPreview();
  };

  const handlePublish = async (value: ProjectData, editor: GjsEditor) => {
    await onPublish((await handleSave(value, editor)) as EditorSaveResult);
  };

  const handleExit = async (value: ProjectData, editor: GjsEditor) => {
    await onExit(await handleSave(value, editor));
  };

  return (
    <Editor
      data={initialData}
      onSave={async (value, editor) => {
        await handleSave(value, editor);
      }}
      onPreview={handlePreview}
      onPublish={async (value, editor) => {
        value.state = "production";
        await handlePublish(value, editor);
      }}
      onExit={async (data, editor) => {
        await handleExit(data, editor);
      }}
      styleManager={styleManager}
      plugins={plugins}
    />
  );
};
