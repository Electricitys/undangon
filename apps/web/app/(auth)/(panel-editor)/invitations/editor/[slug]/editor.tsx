"use client";

import { FC, useMemo } from "react";
import { Editor } from "@repo/editor";
import { ProjectData } from "@repo/editor/components/Editor/provider";
import { FieldFontPicker } from "@/components/pages/editor/fields/field-font-picker";
import { Media, Invitation } from "@/components/providers/payload-types";
import { AssetType } from "@/components/pages/editor/asset-manager";
import { PluginFontPicker } from "@/components/pages/editor/plugins/font-picker/index";
import { DEFAULT_EDITOR_PLUGINS } from "@repo/editor/components/Editor/index";

type EditorWrapperProps = {
  invitation: Invitation;
  assets: Media[];
};

export const EditorWrapper: FC<EditorWrapperProps> = ({ invitation, assets }) => {
  const initialData = useMemo(() => {
    const templateAssets: Media[] = (invitation.assets as Media[]) || [];
    const data: ProjectData = {
      title: "Coba",
      state: "draft",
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

    data.pages = (invitation.data as Partial<ProjectData>)?.pages;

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

    data.dataSources =
      (invitation.data as Partial<ProjectData>)?.dataSources;
    return data;
  }, [invitation, assets]);

  return (
    <Editor
      data={initialData}
      onSave={async (data) => {
        console.log("save", data);
      }}
      onPublish={async (data) => {
        console.log("publish", data);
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
