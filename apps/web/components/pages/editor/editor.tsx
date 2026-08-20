"use client";

import { FC, useMemo } from "react";
import { Editor, Plugin } from "@repo/editor";
import { withContentValues } from "@repo/editor/content-fields";
import { SAMPLE_GUEST, withGuestValues } from "@repo/editor/guest-fields";
import { withRepeatCounts } from "@repo/editor/data-sources/repeat-counts";
import { ProjectData } from "@repo/editor/components/Editor/provider";
import { htmlToBase64 } from "@/components/hooks/html-to-base64";
// Deep-pathed rather than through `@repo/editor/plugins`: only the attribute
// names are wanted here, and the barrel reaches client-only panels.
import {
  DRAG_ATTR,
  DRAG_LABEL_ATTR,
  FRAME_ATTR,
  FREEPOS_ATTR,
} from "@repo/editor/plugins/FreePosition";
import { type Editor as GjsEditor } from "grapesjs";
import {
  UNDANGON_EDITOR_PLUGINS,
  UNDANGON_STYLE_MANAGER,
} from "@/components/pages/editor/editor-config";

export type EditorSaveResult = {
  previewImage: string;
  projectData: ProjectData;
  /**
   * The live editor.
   *
   * Carried because one caller cannot work from `projectData` alone: saving a
   * *block* means serializing a component subtree together with the CSS rules
   * that target it, and those rules are only reachable through `editor.Css`.
   * Client-only by construction — every consumer of this type already runs in
   * the browser.
   */
  editor: GjsEditor;
};

type EditorWrapperProps = {
  title: string;
  projectData: Partial<ProjectData>;
  /** Plugin set for this resource; defaults to the shared editor set. */
  plugins?: Plugin[];
  /** Customer answers to merge into the reserved `content` data source. */
  contentValues?: Record<string, unknown> | null;

  onSave: (value: EditorSaveResult) => Promise<void>;
  onPublish: (value: EditorSaveResult) => Promise<void>;
  onExit: (value: EditorSaveResult | null) => Promise<void>;
  onPreview: () => void;
};

export const UserEditor: FC<EditorWrapperProps> = ({
  onSave,
  onPublish,
  onExit,
  onPreview,

  title,
  projectData,
  plugins,
  contentValues,
}) => {
  const initialData = useMemo(() => {
    const templateData = projectData as Partial<ProjectData>;
    const data: ProjectData = {
      title: title || "Untitled",
      state: templateData.state || "draft",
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
          records: [],
          schema: {
            id: { type: "string" },
            name: { type: "string" },
          },
        },
      ],
    } as ProjectData;

    // `?.length`, not a plain `||`: an empty array is truthy, and a template
    // seeded server-side with its category's content fields arrives as
    // `{ dataSources: [...], pages: [] }` — `pages` is only there because
    // `TemplateDataSchema` requires the key. Without the length check that
    // template would open with **no pages at all** instead of the starter page.
    data.pages = templateData?.pages?.length ? templateData.pages : data.pages;

    // `assets` stays empty on purpose. The asset panel reads from Payload
    // directly (`components/asset-library`), and anything the user picks is
    // registered with GrapesJS on demand — so pre-seeding the whole media
    // library here only cost a full server-side list request per editor load
    // and was stripped again before every save.

    data.dataSources = templateData?.dataSources || data.dataSources;
    data.fontFamilies = templateData?.fontFamilies;
    data.styles = templateData?.styles;

    // Layer the customer's answers over the designer's placeholders, so the
    // canvas shows exactly what preview and production will show. Non-mutating,
    // and a no-op when there are no content fields.
    //
    // The `guest` source is seeded with an obvious placeholder rather than left
    // out. It is the only way the source exists at authoring time — the real
    // values arrive from a `?to=` link, which does not exist while you are
    // designing — and without it the binding picker would have nothing to offer
    // and "Kepada {guest.values.greeting}" would lay out against an empty line.
    // It is stripped again on save; see `resource-editor.tsx`.
    // The `repeat` source is a constant the plain Repeat block iterates — no user
    // data, identical in every project, and stripped again on save.
    return withRepeatCounts(
      withGuestValues(withContentValues(data, contentValues), SAMPLE_GUEST),
    );
  }, [title, projectData, contentValues]);

  // Snapshots the current project into an EditorSaveResult (with a thumbnail of
  // the canvas). Callers decide how to persist — save, publish and exit each
  // invoke exactly one callback so there is no double write.
  const buildResult = async (
    value: ProjectData,
    editor: GjsEditor,
  ): Promise<EditorSaveResult | null> => {
    const el = editor.getContainer();
    if (!el) return null;

    const html = (
      el.getElementsByClassName("gjs-frame")[0] as HTMLIFrameElement
    ).contentDocument?.body as HTMLBodyElement;

    // WebP at an explicit 0.8, and both halves of that matter.
    //
    // This travels as a **base64 data URL inside a JSON PATCH body**, so base64's
    // 33% inflation lands on top of the image size — and it is the largest request
    // the editor makes, fired on every save, publish and exit. A long scrolling
    // invitation produces a very tall render, so these are not small.
    //
    // Previously the quality argument was omitted, so `toDataURL("image/jpeg")`
    // used the browser default of ~0.92 — needlessly high for a thumbnail. On a
    // canvas render (flat colour, large uniform areas, crisp text) WebP at 0.8 is
    // typically 50-70% smaller than that.
    //
    // Nothing is passed for the filename: the server names the row itself from
    // this data URL's mime prefix (`base64ToFileBuffer` → `extForMime`), so a
    // name invented here would never reach disk.
    const fileBase64 = await htmlToBase64(html, {
      mime: "image/webp",
      quality: 0.8,
      /**
       * Strip designer mode's canvas chrome before the shot.
       *
       * `docs/RISKS.md` (`#affordance-in-thumbnails`) records the general problem:
       * both thumbnail paths screenshot the live canvas **DOM**, not the model, so
       * anything a `canvasCss` sheet paints inside the frame lands in the saved
       * WebP. Designer mode paints an outline on every free element and a hairline
       * on its frame, all of it prefixed by `FREEPOS_ATTR` on this very `<body>` —
       * which is the clone root, so removing that one attribute takes the whole
       * sheet out in a single line. The per-element stamps go too, in case a future
       * rule stops depending on the prefix.
       *
       * This is why the mode's stamp is on `<body>` rather than on `<html>` the way
       * `SNAP_LIVE_ATTR` is: on `<html>` it would sit on an ancestor the clone does
       * not carry, and the outline would vanish by accident rather than by design.
       */
      onclone: (_document, clone) => {
        clone.removeAttribute(FREEPOS_ATTR);
        clone
          .querySelectorAll(`[${DRAG_ATTR}], [${DRAG_LABEL_ATTR}], [${FRAME_ATTR}]`)
          .forEach((node) => {
            node.removeAttribute(DRAG_ATTR);
            node.removeAttribute(DRAG_LABEL_ATTR);
            node.removeAttribute(FRAME_ATTR);
          });
      },
    });

    // GrapesJS accumulates an `assets` collection as the user picks images;
    // it is not the source of truth (Payload is), so it never gets persisted.
    delete value.assets;

    return {
      projectData: value,
      previewImage: fileBase64,
      editor,
    };
  };

  return (
    <Editor
      data={initialData}
      onSave={async (value, editor) => {
        const result = await buildResult(value, editor);
        if (result) await onSave(result);
      }}
      onPreview={onPreview}
      onPublish={async (value, editor) => {
        const result = await buildResult(value, editor);
        if (result) await onPublish(result);
      }}
      onExit={async (value, editor) => {
        await onExit(await buildResult(value, editor));
      }}
      styleManager={UNDANGON_STYLE_MANAGER}
      plugins={plugins ?? UNDANGON_EDITOR_PLUGINS}
    />
  );
};
