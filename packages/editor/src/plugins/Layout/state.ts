import type { Component, Editor } from "grapesjs";
import {
  clampFrameOpts,
  decodeFrameOpts,
  encodeFrameOpts,
  FRAME_COLOR_ATTR,
  FRAME_IMAGE_ATTR,
  FRAME_OPTS_ATTR,
  LAYOUT_ATTR,
  type FrameOpts,
  type LayoutMode,
} from "../../layout";

/**
 * Reading and writing the layout mode, which lives on the wrapper component.
 *
 * Everything here goes through `addAttributes` / `removeAttributes` rather than
 * touching the DOM, so a change is an ordinary model edit: undoable, dirtying
 * the document like any other, and saved by whatever already saves the project.
 * `layout/vocabulary.ts` explains why the wrapper and not a project key.
 */

export type LayoutState = FrameOpts & {
  mode: LayoutMode;
  color: string;
  image: string;
};

export const getWrapper = (editor: Editor): Component | undefined =>
  editor.Pages.getSelected()?.getMainComponent();

export const readLayout = (editor: Editor): LayoutState => {
  const attrs = (getWrapper(editor)?.getAttributes() ?? {}) as Record<
    string,
    string
  >;

  return {
    mode: attrs[LAYOUT_ATTR] === "frame" ? "frame" : "responsive",
    ...decodeFrameOpts(attrs[FRAME_OPTS_ATTR]),
    color: attrs[FRAME_COLOR_ATTR] ?? "",
    image: attrs[FRAME_IMAGE_ATTR] ?? "",
  };
};

/**
 * Writes the whole state back, and **removes** every attribute that is not
 * carrying information.
 *
 * A responsive document ends up with the wrapper it had before this mode
 * existed: no `data-srg-layout`, no frame options, nothing. That is what keeps
 * `collectLayoutAssets` returning `null` and a responsive page publishing
 * byte-identical markup and CSS to how it published before the feature.
 *
 * The cost is that toggling the mode off discards a backdrop the designer tuned.
 * `panel.tsx` covers that by holding the settings in React state for the life of
 * the panel, so toggling off to compare and back on again is lossless within a
 * session — the persistence is what is dropped, not the working value.
 */
export const writeLayout = (editor: Editor, state: LayoutState): void => {
  const wrapper = getWrapper(editor);
  if (!wrapper) return;

  const framed = state.mode === "frame";
  const set: Record<string, string> = {};
  const unset: string[] = [];

  const put = (name: string, value: string) =>
    value ? (set[name] = value) : unset.push(name);

  put(LAYOUT_ATTR, framed ? "frame" : "");
  // `encodeFrameOpts` writes only non-defaults, so a frame left at its defaults
  // stores nothing and this attribute stays absent too.
  put(FRAME_OPTS_ATTR, framed ? encodeFrameOpts(clampFrameOpts(state)) : "");
  put(FRAME_COLOR_ATTR, framed ? state.color.trim() : "");
  put(FRAME_IMAGE_ATTR, framed ? state.image.trim() : "");

  if (unset.length) wrapper.removeAttributes(unset);
  if (Object.keys(set).length) wrapper.addAttributes(set);
};
