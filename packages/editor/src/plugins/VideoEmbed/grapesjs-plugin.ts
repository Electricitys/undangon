import type { Plugin as GjsPlugin } from "grapesjs";
import type { Component } from "grapesjs";
import { MEDIA_PICK_COMMAND } from "./picker-plugin";
// The deep module, not `../DataSources`: that barrel reaches the React provider,
// and this plugin runs headlessly on the render path. Same import and same
// reason as `picker-plugin.ts`.
import { hasBoundSrc } from "../DataSources/grapesjs-plugin";
import {
  DEFAULT_MEDIA_MODE,
  isHiddenMode,
  MEDIA_HIDDEN_CLASS,
  MEDIA_MODE_OPTIONS,
  MEDIA_MODE_PRESET,
  MEDIA_MODE_PROP,
  toMediaMode,
} from "./media-vocabulary";

/**
 * The provider values GrapesJS's core `video` component understands, mapped to
 * the *model* method that builds each embed URL.
 *
 * `so` is deliberately absent: a self-hosted video's `src` *is* the file, so
 * there is no URL to derive. It is absent from the **builders** only — every
 * provider goes through `resolveEmbedSrc`, which has one job to do for `so` too.
 *
 * Note `videoId` is shared across all three embed providers, so switching
 * `yt` → `vi` carries a YouTube id into a Vimeo URL. That is core's behaviour and
 * this plugin does not second-guess it.
 */
const EMBED_URL_BUILDER = {
  yt: "getYoutubeSrc",
  ytnc: "getYoutubeNoCookieSrc",
  vi: "getVimeoSrc",
} as const;

type EmbedProvider = keyof typeof EMBED_URL_BUILDER;

/**
 * The permissions an embed frame is handed, and no more.
 *
 * `getYoutubeSrc`/`getVimeoSrc` write `&autoplay=1&mute=1` into the URL and that
 * part has always worked — but Chrome's default allowlist for the `autoplay`
 * permission is `self`, so a **cross-origin** frame cannot autoplay unless the
 * page delegates it here. No `Permissions-Policy` header exists anywhere in the
 * app either, so without this the URL parameter is simply inert and a designer
 * who ticks Autoplay on a YouTube video gets a still frame.
 *
 * `fullscreen` mirrors the `allowfullscreen` core already seeds; the modern
 * attribute supersedes it and both are harmless together.
 *
 * **Deliberately minimal.** This is a capability handed to a third party that
 * `RISKS.md#owner-placed-embeds` already flags for talking to Google directly —
 * `encrypted-media`, `camera`, `microphone` and the rest have no business here.
 */
const EMBED_ALLOW = "autoplay; fullscreen";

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
 * headlessly. This copies the resolved URL into the model's `src` prop, which
 * does serialize and does survive a project save/load round trip.
 *
 * It runs in **all three environments** (see `PluginVideoEmbed.environments`), and
 * both halves are needed for different reasons:
 *
 * - In `editor`, the `component:update:*` listeners keep `src` in step as the
 *   designer edits the traits, so what gets *saved* is already correct.
 * - In `preview`/`production`, `component:add` fires as the stored project loads,
 *   which repairs projects that were saved before this plugin existed. Without
 *   that, every invitation authored earlier would stay broken.
 *
 * `component:add` is the hook rather than a sweep at plugin-init time because
 * `renderProjectData` passes `projectData` to `grapesjs.init` and plugins are
 * attached *before* the project loads — its own docblock notes this — so at init
 * there are no components to sweep.
 *
 * ## The second bug: it used to write an attribute
 *
 * This wrote the URL to `attributes.src` rather than the prop, and the two are
 * not interchangeable. `ComponentImage`'s constructor — `ComponentVideo` extends
 * it — copies `attributes.src` **over** the prop on every load:
 *
 * ```js
 * var src = this.get('attributes').src;
 * if (src && …) this.set('src', src, { silent: true });
 * ```
 *
 * So the attribute did not merely duplicate the prop, it *won* on reload. Dropping
 * the Video block seeded `attributes.src` with an embed URL — the block defaults to
 * `ytnc` — and a designer who then switched to `so` and picked an mp4 wrote the
 * prop, leaving the seeded attribute behind to overwrite it. Their self-hosted clip
 * published as a YouTube embed, and the canvas showed the mp4 the whole time
 * because `getAttrToHTML` resolves the other way round.
 *
 * One place, then: the prop. The attribute is cleared here for every provider, and
 * `render/normalize-video-src.ts` repairs the documents already saved with it,
 * before `grapesjs.init` gets the chance to do the copy above.
 */
/** The self-hosted provider: a real `<video src>` rather than an embed iframe. */
const SELF_HOSTED = "so";

type MediaModel = Component & {
  __srgSyncMediaVisibility(): void;
  __srgApplyMediaPreset(): void;
  __srgMuteForAutoplay(): void;
};

/**
 * A `video` model, plus the URL builders GrapesJS puts on its prototype and the
 * per-provider trait builders this plugin extends.
 */
type SourceTraitsModel = Component & {
  getSourceTraits(): unknown[];
};

/**
 * The parts of a GrapesJS `ComponentView` this plugin's view override touches.
 * Backbone's view surface is not in the public types, so it is named here rather
 * than cast at each use.
 */
type VideoViewLike = {
  el: HTMLElement;
  /** Core's name for the media element. With no wrapper it is `el` itself. */
  videoEl?: HTMLElement;
  model: Component;
  _createElement(tagName: string): HTMLElement;
  setElement(el: HTMLElement): unknown;
  listenTo(obj: unknown, events: string, callback: unknown): unknown;
  renderAttributes(): void;
  updateAttributes(): void;
  updateSrc(): void;
  updateVideo(): void;
  render(): unknown;
  __srgSyncMediaEl(): void;
};

export const GjsPluginVideoEmbed: GjsPlugin = (editor) => {
  const videoType = editor.Components.getType("video");
  const baseGetSourceTraits = videoType?.model?.prototype
    ?.getSourceTraits as undefined | (() => unknown[]);
  const baseGetAttrToHTML = videoType?.model?.prototype
    ?.getAttrToHTML as undefined | (() => Record<string, unknown>);

  /**
   * `ComponentView`'s own methods, reached through the `default` type — that type's
   * view *is* `ComponentView`.
   *
   * The view override below has to call these rather than `_super`, because the
   * class between them is `ComponentImageView`, and its `initialize` runs
   * `fetchFile()` and installs the image placeholder class. Core's own
   * `ComponentVideoView.initialize` performs exactly the same skip, for the same
   * reason.
   */
  const baseView = editor.Components.getType("default")?.view?.prototype as
    | {
        initialize?: (...args: unknown[]) => void;
        render?: () => unknown;
      }
    | undefined;

  /**
   * The self-hosted half of the video component: a picker, and one trait saying
   * what the file is *for*.
   *
   * ## Why `getSourceTraits` and not `defaults.traits`
   *
   * Core rebuilds the trait list wholesale — `ComponentVideo.updateTraits()`
   * runs on construction and on every `change:provider`, and ends in
   * `this.set({ traits })`. Anything added through `defaults.traits` is
   * therefore discarded the moment the component exists. Overriding the builder
   * is the only extension point that survives a provider switch, and it also
   * means these traits appear for `so` and **only** for `so`: a YouTube embed has
   * no file to pick and no audio-only mode.
   */
  editor.Components.addType("video", {
    model: {
      defaults: {
        [MEDIA_MODE_PROP]: DEFAULT_MEDIA_MODE,
      },

      getSourceTraits(this: SourceTraitsModel) {
        const base = baseGetSourceTraits?.call(this) ?? [];
        const [provider, ...rest] = base;

        /**
         * Core's own `src` trait, opted into the two affordances the panel
         * offers for "where does this come from": the asset picker, and a
         * content-field binding. Both flags ride `trait.attributes`, which is
         * how `TraitPropertyField` reads them — see `canRef` on the image.
         */
        const withSrcAffordances = rest.map((trait) => {
          const named = trait as { name?: string };
          return named?.name === "src"
            ? { ...named, canRef: true, canPickAsset: true }
            : trait;
        });

        return [
          // Provider stays first — it is the switch that decides what the rest
          // of this list even is.
          provider,
          {
            type: "select",
            name: MEDIA_MODE_PROP,
            label: "Plays as",
            changeProp: true,
            default: DEFAULT_MEDIA_MODE,
            options: MEDIA_MODE_OPTIONS,
          },
          {
            type: "button",
            name: "pick",
            label: "Choose file",
            command: MEDIA_PICK_COMMAND,
          },
          ...withSrcAffordances,
        ];
      },

      init(this: MediaModel) {
        this.on(`change:${MEDIA_MODE_PROP}`, this.__srgApplyMediaPreset);
        this.on("change:autoplay", this.__srgMuteForAutoplay);
        // Visibility only — see `media-vocabulary.ts` for why the playback
        // traits are deliberately not re-derived here.
        this.__srgSyncMediaVisibility();
      },

      /**
       * Mirrors the mode into the one class that expresses it. Re-derived on
       * construction, so a document saved before the trait existed and a
       * one-line `{ type: "video", provider: "so", mediaMode: "audio" }` from a
       * block definition both converge here.
       */
      __srgSyncMediaVisibility(this: MediaModel) {
        if (this.get("provider") !== SELF_HOSTED) return;

        const hidden = isHiddenMode(this.get(MEDIA_MODE_PROP));
        const has = this.getClasses().includes(MEDIA_HIDDEN_CLASS);
        if (hidden === has) return;

        if (hidden) this.addClass(MEDIA_HIDDEN_CLASS);
        else this.removeClass(MEDIA_HIDDEN_CLASS);
      },

      /**
       * A starting point for the playback traits, applied only when a designer
       * actually switches the mode — never on load, which would undo their own
       * edits on the next reload.
       */
      __srgApplyMediaPreset(this: MediaModel) {
        this.__srgSyncMediaVisibility();
        if (this.get("provider") !== SELF_HOSTED) return;
        this.set(MEDIA_MODE_PRESET[toMediaMode(this.get(MEDIA_MODE_PROP))]);
      },

      /**
       * The two attributes a self-hosted video needs and core never writes.
       *
       * - **`playsinline`.** Without it iOS Safari refuses *inline* playback and
       *   takes over the screen instead, so a background loop simply does not
       *   run on an iPhone even when it is muted. It is not a trait: there is no
       *   invitation that wants the fullscreen takeover, and a designer has no
       *   way to know the attribute exists. A boolean `true` is what core's
       *   `__attrToString` turns into the bare attribute name.
       * - **`allowfullscreen` removed.** Core seeds it on every `ComponentVideo`
       *   for the benefit of an embed `<iframe>`; on a `<video>` element it does
       *   nothing at all, and it has been shipping on every self-hosted node.
       *   Dropped for `so` only — it is load-bearing on the other three
       *   providers, whose branch is left exactly as core wrote it.
       */
      getAttrToHTML(this: Component) {
        const attr = (baseGetAttrToHTML?.call(this) ?? {}) as Record<
          string,
          unknown
        >;
        if (this.get("provider") !== SELF_HOSTED) return attr;

        delete attr.allowfullscreen;
        attr.playsinline = true;
        return attr;
      },

      /**
       * `autoplay` and `muted` are one setting, not two.
       *
       * Every browser refuses to autoplay audible media without a user gesture,
       * so `<video autoplay>` on its own does nothing at all — which is exactly
       * what a designer reported: Autoplay ticked, and a silent still frame on
       * the published page.
       *
       * `MEDIA_MODE_PRESET.video` already says `muted: true`, and the trait even
       * labels that mode *"Video (muted loop)"*. But the preset only runs when a
       * designer **switches** the mode (`media-vocabulary.ts` argues, correctly,
       * against re-deriving it on load), and `video` is the *default* mode — so
       * anyone who accepted the default and ticked Autoplay by hand never went
       * through it. The panel claimed a muted loop while the model was unmuted,
       * and the browser sided with the model.
       *
       * Set on the **model** rather than derived in `getAttrToHTML` so the panel,
       * the canvas and the published page give one answer. Deriving it at
       * serialization would leave the Muted checkbox showing off while the page
       * shipped muted, which is the split ADR 0026 exists to forbid.
       *
       * **Every provider, not just `so`.** The coupling is the browser's, so it
       * holds wherever the video comes from — only its spelling changes.
       * `getYoutubeSrc` writes `&mute=1` and `getVimeoSrc` `&muted=1`, and both
       * read the same `muted` prop, so an embed with `autoplay: true` and
       * `muted: false` published `?&autoplay=1` with no mute parameter and
       * YouTube refused it exactly as a `<video>` would. `resolveEmbedSrc`
       * already listens to `component:update:muted`, so the URL re-resolves from
       * this write with nothing further to wire.
       *
       * **One direction only.** Turning autoplay off leaves `muted` alone: the
       * choice is the designer's again the moment the impossible combination is
       * gone, and forcing it back would undo an edit they can see.
       */
      __srgMuteForAutoplay(this: MediaModel) {
        if (!this.get("autoplay") || this.get("muted")) return;
        this.set("muted" as never, true as never);
      },
    },

    /**
     * The canvas element **is** the published element.
     *
     * ## The divergence this removes
     *
     * Core renders a video into a wrapper it invents in the view layer:
     *
     * ```js
     * ComponentVideoView.prototype.tagName = function () { return 'div'; };
     * // render(): this.el.appendChild(this.renderByProvider(prov));
     * ```
     *
     * while the *model*'s `tagName` is `iframe` or `video`, and `toHTML` — the only
     * thing a published page goes through — emits that. So one component had two
     * shapes:
     *
     * ```html
     * canvas    <div class="w-full aspect-video"><iframe class="gjs-no-pointer" style="width:100%;height:100%"></iframe></div>
     * published <iframe class="w-full aspect-video" src="…"></iframe>
     * ```
     *
     * The designer's classes sat on a wrapper in one surface and on the media
     * element in the other, so any Tailwind selector written against what the
     * editor showed — a child, a sibling, `[&>video]` — broke on publish. It also
     * meant the `poster` trait, which writes `attributes.poster`, landed on the
     * wrapper and never reached the `<video>` at all.
     *
     * ## Why the canvas is what changed
     *
     * The reverse — teaching `toHTML` to emit the wrapper — would have matched the
     * two just as well, and it breaks the cover block's background music. That
     * runtime does `dialog.querySelector(".media-player").play()`, and
     * `.media-player` is the class on a `provider: "so"` video node
     * (`apps/web/…/cover-block.tsx`), so a wrapper would hand it a `<div>` and
     * `.play` would be `undefined`. It would also change the markup of every
     * invitation already published.
     *
     * See `video-canvas-css.ts` for the one thing the wrapper was silently doing
     * that has to be paid for.
     *
     * ## Editor-only by construction
     *
     * Views exist only where there is a canvas — a headless render never
     * constructs one — so nothing here can affect a published page. That is also
     * why `updateSrc` is deliberately **absent**: `DataSources/grapesjs-plugin.ts`
     * owns it for bound sources, and with no wrapper its `this.el.setAttribute("src", …)`
     * becomes exactly right rather than a write onto a discarded `div`. Defining it
     * here too would mean whichever plugin registered last won.
     */
    view: {
      /**
       * The whole fix, in one line: answer with the model's own tag rather than
       * core's hardcoded `'div'`. This restates what `ComponentView.tagName()`
       * already does — it has to be spelled out because the class in between,
       * `ComponentVideoView`, is what pins it.
       *
       * Backbone reads this **once**, when it builds the element, so a later
       * provider switch is `__srgSyncMediaEl`'s problem.
       */
      tagName(this: VideoViewLike): string {
        return String(this.model.get("tagName") ?? "video");
      },

      initialize(this: VideoViewLike, ...args: unknown[]) {
        baseView?.initialize?.apply(this, args);

        // Re-declared rather than inherited, because this replaces core's
        // `initialize` wholesale. `change:src` has to stay wired or a trait edit
        // stops reaching the canvas.
        this.listenTo(this.model, "change:provider", this.__srgSyncMediaEl);
        this.listenTo(this.model, "change:src", this.updateSrc);
        // `poster` is absent on purpose — see `updateVideo`.
        this.listenTo(
          this.model,
          [
            "change:loop",
            "change:autoplay",
            "change:controls",
            "change:muted",
            "change:color",
            "change:rel",
            "change:modestbranding",
          ].join(" "),
          this.updateVideo,
        );
      },

      render(this: VideoViewLike) {
        // Core's alias for the media element. With no wrapper the two are the same
        // node, and keeping the alias is what lets `DataSources`' `updateSrc` — which
        // writes through `this.videoEl` — work unchanged.
        this.videoEl = this.el;
        baseView?.render?.call(this);
        this.updateVideo();
        return this as never;
      },

      /**
       * The playback attributes, for `so` only.
       *
       * **`poster` is not here**, though core's version sets it. Core reads the
       * model *prop*, while `getSourceTraits` declares the trait without
       * `changeProp` — so the trait writes `attributes.poster` and the prop stays
       * empty forever. Assigning it would wipe the attribute `updateAttributes`
       * had just applied. Left alone, the attribute reaches the real `<video>`
       * now that there is no wrapper in the way, which is the poster fix.
       */
      updateVideo(this: VideoViewLike) {
        const { model, el } = this;

        if (model.get("provider") !== SELF_HOSTED) {
          // An embed carries its playback flags inside the query string, so the
          // URL is what has to be rebuilt. `resolveEmbedSrc` also listens to each
          // of these and writes the prop, which reaches the DOM through
          // `change:src`; this keeps core's own path intact behind it.
          model.trigger("change:videoId");
          return;
        }

        const media = el as HTMLVideoElement;
        media.loop = !!model.get("loop");
        media.autoplay = !!model.get("autoplay");
        media.controls = !!model.get("controls");
        media.muted = !!model.get("muted");
      },

      /**
       * Rebuilds the element when the provider switch changes what tag it should
       * be.
       *
       * Core never needs this: its wrapper is always a `div`, which is why
       * `updateTraits` can flip the model's `tagName` with `{ silent: true }` and
       * the comment *"avoid break in view"*. Ours is the media element, so the
       * switch is a different element.
       *
       * `yt`, `ytnc` and `vi` are all `iframe`, so switching between them is not a
       * rebuild — only `so` ↔ any embed crosses `video` ↔ `iframe`. Comparing the
       * tags rather than the providers keeps that distinction in one place.
       */
      __srgSyncMediaEl(this: VideoViewLike) {
        const wanted = String(this.model.get("tagName") ?? "").toLowerCase();
        if (!wanted) return;

        if (this.el.tagName.toLowerCase() === wanted) {
          /**
           * Same element, so only its attributes moved — `updateProviderAttributes`
           * adds `referrerpolicy` for YouTube and drops it for Vimeo. The `src`
           * itself arrives separately, through `change:src`.
           *
           * `renderAttributes` and not `updateAttributes`: the latter runs
           * `__clearAttributes()`, which strips **every** attribute including
           * `class`, and only re-applies the model's own. The runtime classes —
           * `gjs-selected` above all — come back from `updateClasses` →
           * `updateStatus`, which only `renderAttributes` goes on to call. Calling
           * the inner one deselected the component the designer was editing.
           */
          this.renderAttributes();
          this.updateVideo();
          return;
        }

        const previous = this.el;
        const next = this._createElement(wanted);
        // Backbone's `setElement` rebinds the delegated events onto the new node;
        // `render()` below re-applies the attributes and re-registers the
        // element↔view mapping GrapesJS keeps for hit testing.
        this.setElement(next);
        previous.parentNode?.replaceChild(next, previous);
        this.render();
      },
    },
  });

  /**
   * The one place a video's `src` is written — for all four providers.
   *
   * Two things happen here, and the order matters: the stale attribute goes
   * first, unconditionally, because that is the half `so` needs (see the
   * "second bug" section above); only then is a URL derived, which only the
   * three embed providers have.
   */
  const resolveEmbedSrc = (component: Component) => {
    if (component.get("type") !== "video") return;

    // A bound `src` holds a resolver object, not a string. Writing a plain
    // string over it destroys the watcher permanently — the same write
    // `picker-plugin.ts` and `DataSources`' `onActive` override both refuse.
    if (hasBoundSrc(component)) return;

    // Read the raw attributes rather than `getAttributes()`, which also folds in
    // `class`/`style`/`id` and evaluates resolvers.
    const attrs = component.get("attributes") as
      | Record<string, unknown>
      | undefined;
    if (attrs && "src" in attrs) {
      /**
       * `skipWatcherUpdates` for the reason `animation/vocabulary.ts` documents
       * at length: a plain `removeAttributes` reads the siblings back through
       * `getAttributes()`, which returns *evaluated* values, and writes those
       * back — permanently replacing any `data-variable` resolver on the same
       * node with whatever it happened to resolve to.
       */
      component.removeAttributes(["src"], {
        skipWatcherUpdates: true,
      } as never);
    }

    const provider = component.get("provider") as string | undefined;
    const builderName = EMBED_URL_BUILDER[provider as EmbedProvider];
    if (!builderName) return;

    // Here rather than in the block definition, so it also reaches a video whose
    // provider was switched to an embed after it was created — the same reason
    // the URL itself is resolved here.
    //
    // Read fresh: `removeAttributes` above replaces the whole attributes object,
    // so `attrs` is a stale reference by now.
    const current = component.get("attributes") as
      | Record<string, unknown>
      | undefined;
    if (current?.allow !== EMBED_ALLOW) {
      component.addAttributes({ allow: EMBED_ALLOW });
    }

    const builder = (component as VideoComponent)[builderName];
    if (typeof builder !== "function") return;

    const src = builder.call(component);
    // An unconfigured block (`videoId: ''`) still yields a syntactically valid
    // URL pointing at the embed root. Writing it is harmless and keeps the prop
    // consistent with what the canvas shows, so there is nothing to
    // special-case here — see the note on the block definition.
    //
    // Guarded on inequality because this also runs on `component:add` during a
    // headless render, and a needless `set` would mark a freshly loaded project
    // dirty in the editor.
    if (typeof src === "string" && src && component.get("src") !== src) {
      component.set("src", src as never);
    }
  };

  editor.on("component:add", resolveEmbedSrc);
  /**
   * Every trait that feeds a URL builder. `videoId` and `provider` are the two a
   * designer sets directly; the rest are query parameters baked into the same
   * string, so a change to any of them has to re-resolve or `src` goes stale
   * against the canvas.
   *
   * The list is the union of what the three builders read:
   *
   * - `getYoutubeSrc`  — `videoId`, `list`, `autoplay`, `muted`, `controls`,
   *   `loop`, `rel`, `modestbranding`
   * - `getVimeoSrc`    — `videoId`, `autoplay`, `muted`, `loop`, `controls`,
   *   `color`
   *
   * `color` is Vimeo-only and was the one omission: its view listens to
   * `change:color` (core's `ComponentVideoView.initialize` watches it), so the
   * canvas updated while the saved URL kept the old value — the same
   * canvas-versus-published split as the bug above, just narrower.
   */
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
      "component:update:color",
    ].join(" "),
    resolveEmbedSrc,
  );
};
