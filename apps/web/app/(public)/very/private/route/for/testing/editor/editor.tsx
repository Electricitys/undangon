"use client";

import { FC, useMemo } from "react";
import { Editor } from "@/components/pages/editor/editor";
import { ProjectData } from "grapesjs";

export const EditorWrapper: FC = () => {
  const initialData = useMemo(() => {
    const data: ProjectData = {
      assets: [],
      pages: [
        {
          name: "Home page",
          component: `<h1>Start to styling, double click me to edit</h1>`,
        },
      ],
    } as ProjectData;

    data.assets = [];

    data.dataSources = [
      {
        id: "globalData",
        records: [
          {
            id: "user",
            firstName: "Alice",
            value: "THIS IS VALUE",
            isCustomer: true,
            products: [
              { name: "Laptop Pro X15", price: 1200.0 },
              { name: "Wireless Mouse M2", price: 25.99 },
            ],
          },
          {
            id: "testing",
            content: "Tesint content",
            isCustomer: true,
            products: [
              { name: "Laptop Pro X15", price: 1200.0 },
              { name: "Wireless Mouse M2", price: 25.99 },
            ],
          },
        ],
      },
    ];

    return data;
  }, []);

  return <Editor initialData={initialData} />;
};
