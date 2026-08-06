"use client";

import { FC, useMemo } from "react";
import { Editor, Plugin } from "@repo/editor";
import { withContentValues } from "@repo/editor/content-fields";
import { ProjectData } from "@repo/editor/components/Editor/provider";
import { Media } from "@/components/providers/payload-types";
import { AssetType } from "@/components/pages/editor/asset-manager";
import { htmlToBase64 } from "@/components/hooks/html-to-base64";
import { generateId } from "@repo/ui/lib/generate-id";
import { type Editor as GjsEditor } from "grapesjs";
import {
  UNDANGON_EDITOR_PLUGINS,
  UNDANGON_STYLE_MANAGER,
} from "@/components/pages/editor/editor-config";

export type EditorSaveResult = {
  previewImage: string;
  projectData: ProjectData;
  projectAssets: any[];
};

/** Maps a Payload `Media` record to a GrapesJS asset in a given category. */
const toAsset = (
  { id, alt, url, thumbnailURL }: Media,
  category: AssetType["category"],
): AssetType => ({
  assetId: id,
  src: url as string,
  alt,
  thumbnail: thumbnailURL!,
  category,
});

type EditorWrapperProps = {
  title: string;
  slug: string;
  projectData: Partial<ProjectData>;
  publicAssets: Media[];
  userAssets: Media[];
  /** Plugin set for this resource; defaults to the shared editor set. */
  plugins?: Plugin[];
  /** Customer answers to merge into the reserved `content` data source. */
  contentValues?: Record<string, unknown> | null;

  onSave: (value: EditorSaveResult) => Promise<void>;
  onPublish: (value: EditorSaveResult) => Promise<void>;
  onExit: (value: EditorSaveResult | null) => Promise<void>;
  onPreview: () => void;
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
  plugins,
  contentValues,
}) => {
  const initialData = useMemo(() => {
    const templateData = projectData as Partial<ProjectData>;
    const data: ProjectData = {
      title: title || "Untitled",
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
          records: [],
          schema: {
            id: { type: "string" },
            name: { type: "string" },
          },
        },
      ],
    } as ProjectData;

    data.pages = templateData?.pages || data.pages;

    data.assets = [
      ...publicAssets.map((m) => toAsset(m, "public-assets")),
      ...userAssets.map((m) => toAsset(m, "user-assets")),
    ];

    data.dataSources = templateData?.dataSources || data.dataSources;
    data.fontFamilies = templateData?.fontFamilies;
    data.styles = templateData?.styles;

    // Layer the customer's answers over the designer's placeholders, so the
    // canvas shows exactly what preview and production will show. Non-mutating,
    // and a no-op when there are no content fields.
    return withContentValues(data, contentValues);
  }, [title, projectData, publicAssets, userAssets, contentValues]);

  // Snapshots the current project into an EditorSaveResult (with a thumbnail of
  // the canvas). Callers decide how to persist — save, publish and exit each
  // invoke exactly one callback so there is no double write.
  const buildResult = async (
    value: ProjectData,
    editor: GjsEditor,
  ): Promise<EditorSaveResult | null> => {
    const el = editor.getContainer();
    if (!el) return null;

    const html = (
      el.getElementsByClassName("gjs-frame")[0] as HTMLIFrameElement
    ).contentDocument?.body as HTMLBodyElement;

    const fileBase64 = await htmlToBase64(html, {
      filename: `${slug}_thumbnail_${generateId()}.jpeg`,
      mime: "image/jpeg",
    });

    const assets = [
      ...publicAssets.map((m) => toAsset(m, "public-assets")),
      ...userAssets.map((m) => toAsset(m, "user-assets")),
    ];

    delete value.assets;

    return {
      projectData: value,
      previewImage: fileBase64,
      projectAssets: assets,
    };
  };

  return (
    <Editor
      data={initialData}
      onSave={async (value, editor) => {
        const result = await buildResult(value, editor);
        if (result) await onSave(result);
      }}
      onPreview={onPreview}
      onPublish={async (value, editor) => {
        const result = await buildResult(value, editor);
        if (result) await onPublish(result);
      }}
      onExit={async (value, editor) => {
        await onExit(await buildResult(value, editor));
      }}
      styleManager={UNDANGON_STYLE_MANAGER}
      plugins={plugins ?? UNDANGON_EDITOR_PLUGINS}
    />
  );
};
