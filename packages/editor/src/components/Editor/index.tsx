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

export const DEFAULT_EDITOR_PLUGINS = [
  PluginBlocks,
  PluginLayers,
  PluginDataSources,
  PluginCanvasViewport,
  PluginGeneral,
];

export const Editor: FC<PropsWithChildren<EditorProps>> = ({
  children,
  data,
  onChange,
  onPublish,
  onAction,
  onSave,
  onExit,
  viewports,
  plugins,
  editorConfig,

  styleManager,
}) => {
  return (
    <EditorProvider
      data={data}
      onChange={onChange}
      onPublish={onPublish}
      onAction={onAction}
      onSave={onSave}
      onExit={onExit}
      viewports={viewports}
      plugins={plugins || DEFAULT_EDITOR_PLUGINS}
      editorConfig={editorConfig}

      styleManager={styleManager}
    >
      <Layout>{children}</Layout>
    </EditorProvider>
  );
};
