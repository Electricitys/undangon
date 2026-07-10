"use client";

import { FC, PropsWithChildren } from "react";
import { Layout } from "./components/Layout";
import { EditorProps, EditorProvider } from "./provider";
import {
  PluginBlocks,
  PluginDataSources,
  PluginLayers,
  PluginCanvasViewport,
  PluginGeneral,
} from "@repo/editor/plugins";

export const Editor: FC<PropsWithChildren<EditorProps>> = ({
  children,
  data,
  onChange,
  onPublish,
  onAction,
  onSave,
  viewports,
  plugins,
  editorConfig,
}) => {
  return (
    <EditorProvider
      data={data}
      onChange={onChange}
      onPublish={onPublish}
      onAction={onAction}
      onSave={onSave}
      viewports={viewports}
      plugins={
        plugins || [
          PluginBlocks,
          PluginLayers,
          PluginDataSources,
          PluginCanvasViewport,
          PluginGeneral,
        ]
      }
      editorConfig={editorConfig}
    >
      <Layout>{children}</Layout>
    </EditorProvider>
  );
};
