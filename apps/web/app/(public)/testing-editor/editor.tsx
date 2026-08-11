"use client";

import { FC, useMemo } from "react";
import { Editor } from "@repo/editor";
import { ProjectData } from "@repo/editor/components/Editor/provider";
import {
  UNDANGON_STANDALONE_EDITOR_PLUGINS,
  UNDANGON_STYLE_MANAGER,
} from "@/components/pages/editor/editor-config";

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
      styleManager={UNDANGON_STYLE_MANAGER}
      // Not the panel's set: this route is public, so the asset manager and
      // block library have no space and no session to work against.
      plugins={UNDANGON_STANDALONE_EDITOR_PLUGINS}
    />
  );
};
