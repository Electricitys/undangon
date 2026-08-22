import grapesjs, { ProjectData } from "grapesjs";
import { Plugin } from "../types/plugin";
import { pluginsForEnv } from "../helper/plugins-for-env";
import { hoistBoundStyles } from "./bound-styles";
import { withContentValues } from "../content-fields";
import { withGuestValues, type GuestValues } from "../guest-fields";
import { withRepeatCounts } from "../data-sources/repeat-counts";
import { HEADLESS_RENDER_OPTIONS } from "../components/Editor/constants/default-options";
import { normalizeLegacyMedia } from "./normalize-legacy-media";
import { normalizeVideoSrc } from "./normalize-video-src";
import { mirrorRulesForRenamedIds, withUniqueIds } from "./repeat-row-ids";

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
 * Two reserved data sources are merged in here, before `grapesjs.init`, rather
 * than at each call site: `contentValues` (a customer's answers to the designer's
 * content fields) and `guest` (who the personalised link is addressed to).
 * Plugins run *before* `loadData`, so a plugin could not seed the records; and
 * doing it here means every public route — `/i`, `/i/preview`, `/t`, `/t/preview`
 * — picks both merges up from one place, preserving the invariant that preview
 * and production differ only by `data-env`.
 *
 * `guest` is merged **unconditionally**, including when there is none. Most views
 * of a published invitation carry no `?to=` code, and seeding an empty record is
 * what makes a "Kepada {guest.values.name}" binding degrade to "Kepada " rather
 * than leaving a resolver pointing at a source that does not exist.
 */
export function renderProjectData(
  projectData: ProjectData,
  opts: {
    plugins: Plugin[];
    env: RenderEnv;
    contentValues?: Record<string, unknown> | null;
    guest?: GuestValues | null;
  },
): RenderResult {
  const editor = grapesjs.init({
    // `withRepeatCounts` outermost, and unconditional: it is a constant the plain
    // Repeat block iterates, and it has to be *in* `projectData` — the `dataSources`
    // init option alone is reset by the load, which resolves every repeat to one row.
    // `normalizeLegacyMedia` innermost: it repairs rules saved into the old
    // `(max-width: 599px)` default, and a document that was published and never
    // reopened has no other chance to be repaired. That is what makes this a
    // render-time fix rather than a database migration.
    // `normalizeVideoSrc` sits beside it for the same reason, and *must* run
    // before `init`: it strips the stale `attributes.src` that GrapesJS's
    // `ComponentImage` constructor would otherwise copy over a self-hosted
    // video's real file, publishing a YouTube URL inside a `<video>`.
    projectData: withRepeatCounts(
      withGuestValues(
        withContentValues(
          normalizeVideoSrc(
            normalizeLegacyMedia(projectData as { styles?: unknown }),
          ) as ProjectData,
          opts.contentValues,
        ),
        opts.guest,
      ),
    ),
    headless: true,
    plugins: pluginsForEnv(opts.plugins, opts.env).map((p) => p.plugin!),
    ...HEADLESS_RENDER_OPTIONS,
    ...(opts.env === "preview" ? { devicePreviewMode: true } : {}),
  });

  const rendered = editor.getHtml({
    asDocument: false,
    tag: "div",
    keepInlineStyle: true,
    /**
     * Turns every `data-srg-style-*` marker into a real declaration — the whole
     * published-page half of a bound style ([ADR 0038]).
     *
     * `opts.attributes` is a GrapesJS seam nothing here used before: `__attrToString`
     * runs it for **every** component of every type, after `getAttrToHTML`, and the
     * options propagate to children. So one function covers a bound `div`, `text` and
     * `image` alike, with no component type to register and no string transform.
     *
     * ⚠️ **After `getAttrToHTML`** is load-bearing. `ComponentImage` and
     * `ComponentVideo` override that method and call `_super` without `opts`, so the
     * `keepInlineStyle: true` above is silently dropped and an image's own inline
     * style is deleted — see RISKS. A style added here is added after that deletion,
     * which is why a bound image publishes correctly anyway.
     */
    attributes: (_component, attributes) => hoistBoundStyles(attributes),
  });

  // A repeat renders N clones of one stored item, so every row emits the
  // template's ids. Renaming has to happen on the string — the rows share one
  // component identity until they are serialized — and the styles that were
  // written against those ids have to be mirrored onto the new ones before
  // `getCss` reads them. See `repeat-row-ids.ts`.
  const { html, renamed } = withUniqueIds(rendered);
  mirrorRulesForRenamedIds(editor, renamed);

  const css = editor.getCss({ keepUnusedStyles: true }) ?? "";

  return { html, css };
}
