import type { Plugin as GjsPlugin } from "grapesjs";
import type { Component } from "grapesjs";

/**
 * The provider values GrapesJS's core `video` component understands, mapped to
 * the *model* method that builds each embed URL.
 *
 * `so` is deliberately absent: a source-provider video already carries a real
 * `src` on the model, so it serializes correctly on its own and needs no help.
 */
const EMBED_URL_BUILDER = {
  yt: "getYoutubeSrc",
  ytnc: "getYoutubeNoCookieSrc",
  vi: "getVimeoSrc",
} as const;

type EmbedProvider = keyof typeof EMBED_URL_BUILDER;

/** A `video` model, plus the URL builders GrapesJS puts on its prototype. */
type VideoComponent = Component & Partial<Record<
  (typeof EMBED_URL_BUILDER)[EmbedProvider],
  () => string
>>;

/**
 * Makes an embedded video survive to a published page.
 *
 * ## The bug this exists for
 *
 * GrapesJS's core `video` component resolves its embed URL in the **view**:
 *
 * ```js
 * ComponentVideoView.prototype.updateSrc = function () {
 *   ...
 *   videoEl.src = src;   // the DOM element — never the model
 * };
 * ```
 *
 * So the URL lives only on the canvas's DOM node. The *model* keeps `provider`
 * and `videoId` and no `src`, which means:
 *
 * - the saved project JSON contains no embed URL — verified: a project authored
 *   with `{ provider: 'ytnc', videoId: '…' }` serializes with no `youtube` string
 *   in it anywhere;
 * - the headless render (`getHtml()`, which reads the model) emits a bare
 *   `<iframe allowfullscreen referrerpolicy="…"></iframe>` with **no `src`**;
 * - so the video plays perfectly for the designer and shows an empty frame to
 *   every guest.
 *
 * That is the same shape of failure as ADR 0007 — correct on the canvas, broken
 * on the published page, and invisible until someone actually looks at a live
 * invitation.
 *
 * ## The fix
 *
 * The URL builders are on the **model** prototype, not the view, so they work
 * headlessly. This copies the resolved URL into a real attribute, which does
 * serialize and does survive a project save/load round trip.
 *
 * It runs in **all three environments** (see `PluginVideoEmbed.environments`), and
 * both halves are needed for different reasons:
 *
 * - In `editor`, the `component:update:*` listeners keep the attribute in step as
 *   the designer edits the traits, so what gets *saved* is already correct.
 * - In `preview`/`production`, `component:add` fires as the stored project loads,
 *   which repairs projects that were saved before this plugin existed. Without
 *   that, every invitation authored earlier would stay broken.
 *
 * `component:add` is the hook rather than a sweep at plugin-init time because
 * `renderProjectData` passes `projectData` to `grapesjs.init` and plugins are
 * attached *before* the project loads — its own docblock notes this — so at init
 * there are no components to sweep.
 */
export const GjsPluginVideoEmbed: GjsPlugin = (editor) => {
  const resolveEmbedSrc = (component: Component) => {
    if (component.get("type") !== "video") return;

    const provider = component.get("provider") as string | undefined;
    const builderName = EMBED_URL_BUILDER[provider as EmbedProvider];
    if (!builderName) return;

    const builder = (component as VideoComponent)[builderName];
    if (typeof builder !== "function") return;

    const src = builder.call(component);
    // An unconfigured block (`videoId: ''`) still yields a syntactically valid
    // URL pointing at the embed root. Writing it is harmless and keeps the
    // attribute consistent with what the canvas shows, so there is nothing to
    // special-case here — see the note on the block definition.
    if (typeof src === "string" && src) component.addAttributes({ src });
  };

  editor.on("component:add", resolveEmbedSrc);
  // Every trait that feeds a URL builder. `videoId` and `provider` are the two a
  // designer sets directly; the rest are query parameters baked into the same
  // string, so a change to any of them has to re-resolve or the attribute goes
  // stale against the canvas.
  editor.on(
    [
      "component:update:provider",
      "component:update:videoId",
      "component:update:rel",
      "component:update:modestbranding",
      "component:update:autoplay",
      "component:update:loop",
      "component:update:muted",
      "component:update:controls",
      "component:update:list",
    ].join(" "),
    resolveEmbedSrc,
  );
};
