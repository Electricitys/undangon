"use client";

import { FC, useMemo } from "react";
import { Editor } from "@repo/editor";
import { ProjectData } from "@repo/editor/components/Editor/provider";
import { PluginContentFields } from "@repo/editor/plugins";
import {
  UNDANGON_STANDALONE_EDITOR_PLUGINS,
  UNDANGON_STYLE_MANAGER,
} from "@/components/pages/editor/editor-config";
import { fixtureData, type FixtureName } from "./fixture";

/**
 * `?fixture=template` seeds a half-authored template and adds the Content Fields
 * panel, so the designer-side panels can be exercised on the one route that needs
 * no session, no record and no database. See `./fixture.ts` for what that buys and
 * the rules it keeps. Without the parameter this is byte-for-byte the page it has
 * always been.
 *
 * Deliberately **not** `templateEditorPlugins()`: that set carries the asset
 * manager, the block library and a presets loader, all of which want a session
 * this route does not have.
 */
export const EditorWrapper: FC<{ fixture?: FixtureName }> = ({ fixture }) => {
  const plugins = useMemo(
    () =>
      fixture
        ? [...UNDANGON_STANDALONE_EDITOR_PLUGINS, PluginContentFields]
        : UNDANGON_STANDALONE_EDITOR_PLUGINS,
    [fixture],
  );

  const initialData = useMemo(() => {
    if (fixture) return fixtureData(fixture);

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
  }, [fixture]);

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
      plugins={plugins}
    />
  );
};
