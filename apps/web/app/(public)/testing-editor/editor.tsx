"use client";

import { FC, useMemo } from "react";
import { Editor } from "@repo/editor";
import { ProjectData } from "@repo/editor/components/Editor/provider";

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

    data.variables = {
      _meta: { type: "root" },
      globalData: {
        _meta: { type: "group" },
        default_color: {
          _meta: {
            type: "input",
            label: "Default Color",
          },
          value: "red",
        },
      },
    };

    return data;
  }, []);

  return <Editor data={initialData} />;
};
