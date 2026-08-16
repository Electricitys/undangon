"use client";

import { FC, PropsWithChildren } from "react";
import { Layout } from "./components/Layout";
import { EditorProps, EditorProvider } from "./provider";
import {
  PluginAnimation,
  PluginBlocks,
  PluginDataSources,
  PluginLayers,
  PluginCanvasViewport,
  PluginEmptyState,
  PluginGeneral,
} from "@repo/editor/plugins";

export const DEFAULT_EDITOR_PLUGINS = [
  PluginBlocks,
  PluginLayers,
  PluginDataSources,
  PluginCanvasViewport,
  PluginGeneral,
  PluginAnimation,
  PluginEmptyState,
];

export const Editor: FC<PropsWithChildren<EditorProps>> = ({
  children,
  plugins,
  ...props
}) => {
  return (
    <EditorProvider {...props} plugins={plugins || DEFAULT_EDITOR_PLUGINS}>
      <Layout>{children}</Layout>
    </EditorProvider>
  );
};
