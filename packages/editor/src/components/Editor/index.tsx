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
  PluginDropPreview,
  PluginEmptyState,
  PluginGeneral,
  PluginCanvasMenu,
  PluginLoadingScreenPreview,
  PluginScrollSnapPreview,
  PluginSelectionHandle,
} from "@repo/editor/plugins";
// Deep-pathed for the reason `plugins/index.ts` documents: `PluginVideoEmbed`
// beside it runs on the server render path, so that module stays out of the
// barrel and its editor-only half comes from here.
import { PluginMediaPicker } from "@repo/editor/plugins/VideoEmbed";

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
  // Right-click on the canvas. After `PluginGeneral` and `PluginBox`, whose
  // commands its items run.
  PluginCanvasMenu,
  PluginAnimation,
  PluginEmptyState,
  // The flow-drag drop preview — shares EmptyState's drag lifecycle and its
  // drop-target blue; reordering exists in every editor, so no designer gate.
  PluginDropPreview,
  // The canvas toggle only. The component types it toggles come from
  // `PluginScrollSnap`, which is in `UNDANGON_RUNTIME_PLUGINS` because they have
  // to be registered on the server render path too.
  PluginScrollSnapPreview,
  // Likewise: the toggle only. `PluginLoadingScreen` carries the component type
  // and lives in `UNDANGON_RUNTIME_PLUGINS`, because a published page has to be
  // able to build a splash.
  PluginLoadingScreenPreview,
  // The handle on the selection: a move grip in every mode, plus a rotate grip in
  // Designer mode. `renderToCanvas` only, so it is inert wherever there is no
  // canvas — and it reads `plugins/FreePosition`'s gate rather than keeping a
  // second opinion about what may be dragged (ADR 0029).
  PluginSelectionHandle,
  // The asset picker behind every `src` trait — image, and self-hosted audio or
  // video. Editor-only: a headless render has nothing to pick.
  PluginMediaPicker,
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
