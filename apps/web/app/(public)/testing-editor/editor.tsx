"use client";

import { FC, useMemo } from "react";
import { Editor } from "@repo/editor";
import { ProjectData } from "@repo/editor/components/Editor/provider";
import { FieldFontPicker } from "@/components/pages/editor/fields/field-font-picker";
import { DEFAULT_EDITOR_PLUGINS } from "@repo/editor/components/Editor/index";
import { PluginFontPicker } from "@/components/pages/editor/plugins/font-picker/index";

export const EditorWrapper: FC = () => {
  const initialData = useMemo(() => {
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

    data.assets = [];

    return data;
  }, []);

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
