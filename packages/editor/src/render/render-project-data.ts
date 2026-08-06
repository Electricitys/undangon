import grapesjs, { ProjectData } from "grapesjs";
import { Plugin } from "../types/plugin";
import { pluginsForEnv } from "../helper/plugins-for-env";
import { withContentValues } from "../content-fields";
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
 *
 * `contentValues` (a customer's answers to the designer's content fields) is
 * merged in here, before `grapesjs.init`, rather than at each call site. Plugins
 * run *before* `loadData`, so a plugin could not seed the records; and doing it
 * here means every public route — `/i`, `/i/preview`, `/t`, `/t/preview` — picks
 * the merge up from one place, preserving the invariant that preview and
 * production differ only by `data-env`.
 */
export function renderProjectData(
  projectData: ProjectData,
  opts: {
    plugins: Plugin[];
    env: RenderEnv;
    contentValues?: Record<string, unknown> | null;
  },
): RenderResult {
  const editor = grapesjs.init({
    projectData: withContentValues(projectData, opts.contentValues),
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
