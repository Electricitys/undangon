import type { Plugin } from "@repo/editor/types/plugin";
// The specific module, never `@repo/editor/plugins` — that barrel re-exports the
// interactive panels, and this file is imported by the public render path. Doing
// it the barrel way breaks the build with "createContext in a Server Component".
import { PluginVideoEmbed } from "@repo/editor/plugins/VideoEmbed";
import { PluginColumns } from "@repo/editor/plugins/Columns";
import { PluginLink } from "@repo/editor/plugins/Link";
import { PluginValueFormat } from "@repo/editor/plugins/ValueFormat";
import { PluginRepeat } from "@repo/editor/plugins/Repeat";
import { PluginScrollSnap } from "@repo/editor/plugins/ScrollSnap";
import { PluginLoadingScreen } from "@repo/editor/plugins/LoadingScreen";
import { PluginLottie } from "@repo/editor/plugins/Lottie";
import { PluginCountdownBlock } from "@repo/editor/plugins/Countdown";
import { PluginAgendaBlock } from "@repo/editor/plugins/Agenda";
import { PluginGalleryBlock } from "@repo/editor/plugins/Gallery";
import { PluginLocationBlock } from "@repo/editor/plugins/Location";
import { PluginShareBlock } from "@repo/editor/plugins/Share";
import { PluginDresscodeBlock } from "@repo/editor/plugins/Dresscode";
import { PluginBoundStyles } from "@repo/editor/plugins/BoundStyles";
import { PluginFontPicker } from "@/components/pages/editor/plugins/font-picker/index";
import { PluginCoverBlock } from "@/components/pages/editor/plugins/cover-block";
import { PluginRsvpBlock } from "@/components/pages/editor/plugins/rsvp-block";
import { PluginWishesBlock } from "@/components/pages/editor/plugins/wishes-block";
import { PluginGiftBlock } from "@/components/pages/editor/plugins/gift-block";

/**
 * Styling/runtime plugins that also run headlessly in preview/production. Kept
 * in a server-safe module (no React hooks / client editor UI) so the public
 * render path can import it without dragging the interactive editor into a
 * server component. The client `UNDANGON_EDITOR_PLUGINS` spreads this in, so
 * "what runs at render time" is declared exactly once.
 */
export const UNDANGON_RUNTIME_PLUGINS: Plugin[] = [
  PluginFontPicker, // environments: editor, preview, production
  /**
   * Links, and it needs `production` for a **security** reason rather than a
   * rendering one: it extends the core `link` type's `getAttrToHTML`, which is
   * what `getHtml()` calls, and that is where an `href` is checked against an
   * allowlist before a guest's browser sees it. An `href` can be bound to a
   * content field a *customer* fills in, so `javascript:` has to be refused on
   * the render path and not only in the editor. Editor-only would sanitise the
   * canvas and publish the raw value — the worst possible split.
   */
  PluginLink, // environments: editor, preview, production
  /**
   * Formats a bound date, and it needs `production` for the same reason
   * `PluginLink` does: the whole feature is what a *guest* reads. Editor-only
   * would format the canvas and publish the raw `2026-11-14T09:00`, so a designer
   * would watch it work and ship the bug. [ADR 0034].
   */
  PluginValueFormat, // environments: editor, preview, production
  // The layout primitive, not a feature block — but it must run at render time all
  // the same: its `init` reconciles cells against the `columns` prop, so a project
  // holding `{ type: "srg-comp-columns-1", columns: 3 }` would publish two cells
  // without it.
  PluginColumns, // environments: editor, preview, production
  // The other layout primitive, and it needs `production` for the same reason: its
  // `init` reconciles the row count against the `count` prop, so a saved
  // `{ type: "srg-comp-repeat-1", count: 5 }` would publish as a bare div without it.
  PluginRepeat, // environments: editor, preview, production
  // The third layout primitive — a self-contained scroll port whose panels snap.
  // It ships no runtime JS (it is only Tailwind classes), but the *types* still have
  // to be registered here: the port's `init` reconciles panels against the `panels`
  // prop and derives every class from the traits, so a saved
  // `{ type: "srg-comp-snap-1", panels: 5 }` would publish as a bare div with no
  // panels and no snapping. The **Live snap** canvas toggle is a separate,
  // editor-only plugin and deliberately not in this list.
  PluginScrollSnap, // environments: editor, preview, production
  PluginCoverBlock, // environments: editor, preview, production
  PluginRsvpBlock, // environments: editor, preview, production
  PluginWishesBlock, // environments: editor, preview, production
  PluginGiftBlock, // environments: editor, preview, production
  // The five that fill the rest of the invitation reading order. Each needs `production`
  // for a concrete reason: the countdown's clock runs there, the agenda's calendar links
  // and the location's map URL are composed there, the gallery's lightbox is entirely
  // script-driven, and the share block's URL is only knowable from `location`.
  PluginCountdownBlock, // environments: editor, preview, production
  PluginAgendaBlock, // environments: editor, preview, production
  PluginGalleryBlock, // environments: editor, preview, production
  PluginLocationBlock, // environments: editor, preview, production
  PluginShareBlock, // environments: editor, preview, production
  /**
   * ⚠️ The one section block that is **editor-only**, and deliberately so. Its
   * swatches are `svg > rect` with the row's colour in the rect's `fill`
   * presentation attribute, resolved by GrapesJS core — so a published dresscode
   * needs no plugin and no JavaScript at all ([ADR 0036]). All this contributes is
   * the Blocks entry and the listener that declares the `dresscode` field, both of
   * which only mean anything in the editor. It sits in this list rather than in
   * `editor-config.tsx` so "which plugins exist" stays one declaration;
   * `pluginsForEnv` is what keeps it out of the render path.
   */
  PluginDresscodeBlock, // environments: editor
  /**
   * Paints a data-bound style declaration on the canvas. Editor-only on purpose:
   * `renderProjectData` hoists the same `data-srg-style-*` markers itself in its
   * `getHtml` call, so the render path needs nothing from this — which is what makes
   * a bug in it a fidelity bug rather than a broken page ([ADR 0038]).
   */
  PluginBoundStyles, // environments: editor
  // Not an Undangon feature block — it repairs GrapesJS's own `video` component,
  // which resolves its embed URL in the view layer and therefore serializes
  // without a `src`. Must run at render time or every embedded video publishes as
  // an empty iframe.
  PluginVideoEmbed, // environments: editor, preview, production
  // The splash that covers an invitation until it is readable. Needs `production`
  // for two attributes: `data-srg-loader`, which is what `collectLoaderAssets`
  // scans the rendered markup for, and `data-open`, which the animation runtime's
  // cover gate reads. Unregistered, it publishes as a bare section — the splash
  // appears inline, halfway down the invitation.
  PluginLoadingScreen, // environments: editor, preview, production
  // An uploaded Lottie animation. Needs `production` for the poster as much as
  // for the animation: unregistered, the type degrades to a bare div and the
  // still `<img>` that a page shows when the player is blocked or slow is not in
  // the markup at all — so the failure mode would be a hole rather than a
  // plainer page. `data-srg-lottie` is also what `collectLottieAssets` scans for.
  PluginLottie, // environments: editor, preview, production
];
