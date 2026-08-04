import grapesjs, { ProjectData } from "grapesjs";
import { Plugin } from "../types/plugin";
import { pluginsForEnv } from "../helper/plugins-for-env";
import { HEADLESS_RENDER_OPTIONS } from "../components/Editor/constants/default-options";

export type RenderEnv = "preview" | "production";

export type RenderResult = { html: string; css: string };

/**
 * Renders a saved GrapesJS project to HTML + CSS headlessly, applying only the
 * runtime plugins that opt into `env` (via `Plugin.environments`). Used behind
 * the public preview/production pages so their output stays consistent with the
 * editor's runtime wiring.
 *
 * Always emits CSS (`getCss`) — the previous invitation pages skipped this and
 * lost every non-inline style.
 */
export function renderProjectData(
  projectData: ProjectData,
  opts: { plugins: Plugin[]; env: RenderEnv },
): RenderResult {
  const editor = grapesjs.init({
    projectData,
    headless: true,
    plugins: pluginsForEnv(opts.plugins, opts.env).map((p) => p.plugin!),
    ...HEADLESS_RENDER_OPTIONS,
    ...(opts.env === "preview" ? { devicePreviewMode: true } : {}),
  });

  const html = editor.getHtml({
    asDocument: false,
    tag: "div",
    keepInlineStyle: true,
  });
  const css = editor.getCss({ keepUnusedStyles: true }) ?? "";

  return { html, css };
}
