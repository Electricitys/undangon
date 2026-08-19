"use client";

import { FC, PropsWithChildren } from "react";
import { Layout } from "./components/Layout";
import { EditorProps, EditorProvider } from "./provider";
import {
  PluginAnimation,
  PluginBlocks,
  PluginBox,
  PluginDataSources,
  PluginLayers,
  PluginLayout,
  PluginCanvasViewport,
  PluginEmptyState,
  PluginGeneral,
  PluginScrollSnapPreview,
} from "@repo/editor/plugins";

export const DEFAULT_EDITOR_PLUGINS = [
  PluginBlocks,
  // Before the runtime plugins that carry Columns/Repeat/ScrollSnap, because block
  // order within a category is registration order — so the least opinionated layout
  // block sits first in the Layout list.
  PluginBox,
  PluginLayers,
  PluginDataSources,
  // Below the structural panels: the layout mode is a property of the whole
  // document, and a designer reaches for it once rather than while building.
  PluginLayout,
  PluginCanvasViewport,
  PluginGeneral,
  PluginAnimation,
  PluginEmptyState,
  // The canvas toggle only. The component types it toggles come from
  // `PluginScrollSnap`, which is in `UNDANGON_RUNTIME_PLUGINS` because they have
  // to be registered on the server render path too.
  PluginScrollSnapPreview,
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
