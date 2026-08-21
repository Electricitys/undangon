import { describe, expect, it } from "vitest";
import grapesjs, { type Component, type Editor } from "grapesjs";
import { HEADLESS_RENDER_OPTIONS } from "../../components/Editor/constants/default-options";
import { findUnrenderableTypes } from "../../spec/component-types";
import { GjsPluginVideoEmbed } from "./grapesjs-plugin";
import { assetTypesFor } from "./picker-plugin";
import GjsDataSourcePlugin from "../DataSources/grapesjs-plugin";
import { VIDEO_CANVAS_CSS } from "./video-canvas-css";

/**
 * A headless editor built the way `renderProjectData` builds one, optionally with
 * the plugin attached — which is the whole point, because the bug under test is
 * *specifically* that the editor's view layer papers over it and the headless
 * render does not.
 */
const headless = (opts: { projectData?: object; withPlugin?: boolean } = {}): Editor =>
  grapesjs.init({
    headless: true,
    ...HEADLESS_RENDER_OPTIONS,
    ...(opts.projectData ? { projectData: opts.projectData } : {}),
    ...(opts.withPlugin ? { plugins: [GjsPluginVideoEmbed] } : {}),
  } as never);

const html = (editor: Editor): string =>
  editor.getHtml({ asDocument: false, tag: "div", keepInlineStyle: true });

/** What a designer's editor saves: `provider` + `videoId`, and no resolved URL. */
const authorLegacyProject = (component: object): object => {
  const editor = headless();
  editor.addComponents(component as never);
  return editor.getProjectData() as object;
};

describe("video embeds", () => {
  /**
   * The regression this plugin exists for.
   *
   * GrapesJS's `ComponentVideoView.updateSrc` ends with `videoEl.src = src` — it
   * writes to the canvas DOM node and never to the model. So the URL is real in
   * the editor and absent from the saved project, and a published page emits an
   * iframe with no `src`. Same shape as ADR 0007: correct on the canvas, broken
   * for every guest, invisible until somebody opens a live invitation.
   */
  it("is not serialized by GrapesJS on its own", () => {
    const projectData = authorLegacyProject({
      type: "video",
      provider: "ytnc",
      videoId: "dQw4w9WgXcQ",
    });

    expect(JSON.stringify(projectData)).not.toContain("youtube");
    // An iframe with nothing to load.
    const rendered = html(headless({ projectData }));
    expect(rendered).toContain("<iframe");
    expect(rendered).not.toContain("src=");
  });

  it("repairs a project saved before the plugin existed", () => {
    // The reason `environments` includes preview/production and not just editor:
    // without this, every invitation authored earlier stays broken forever.
    const projectData = authorLegacyProject({
      type: "video",
      provider: "ytnc",
      videoId: "dQw4w9WgXcQ",
      rel: 0,
      modestbranding: 1,
    });

    expect(html(headless({ projectData, withPlugin: true }))).toContain(
      "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ",
    );
  });

  it("writes the resolved URL into the saved project when authoring", () => {
    // The editor half: what gets *saved* should already be correct, so the render
    // path is a safety net rather than the mechanism.
    const editor = headless({ withPlugin: true });
    const [video] = editor.addComponents({
      type: "video",
      provider: "ytnc",
      videoId: "dQw4w9WgXcQ",
    } as never);
    // Setting the trait, as the designer does.
    video!.set("videoId" as never, "abc123XYZ_-" as never);

    expect(JSON.stringify(editor.getProjectData())).toContain(
      "youtube-nocookie.com/embed/abc123XYZ_-",
    );
  });

  it("uses the no-cookie host and suppresses related videos", () => {
    // `rel` defaults to 1 in GrapesJS, which lets YouTube suggest unrelated videos
    // from other channels when the clip ends — the wrong ending for a wedding
    // invitation. These two are the reason the block sets them explicitly.
    const editor = headless({ withPlugin: true });
    editor.addComponents({
      type: "video",
      provider: "ytnc",
      videoId: "dQw4w9WgXcQ",
      rel: 0,
      modestbranding: 1,
    } as never);

    const rendered = html(editor);
    expect(rendered).toContain("youtube-nocookie.com");
    expect(rendered).not.toContain("www.youtube.com/embed");
    expect(rendered).toContain("rel=0");
    expect(rendered).toContain("modestbranding=1");
  });

  it("resolves vimeo, and leaves a source-provider video alone", () => {
    const vimeo = headless({ withPlugin: true });
    vimeo.addComponents({
      type: "video",
      provider: "vi",
      videoId: "76979871",
    } as never);
    expect(html(vimeo)).toContain("player.vimeo.com/video/76979871");

    // `so` already carries a real `src` on the model, so it serializes unaided —
    // which is why the plugin deliberately has no entry for it.
    const source = headless({ withPlugin: true });
    source.addComponents({
      type: "video",
      provider: "so",
      src: "https://example.com/clip.mp4",
    } as never);
    const rendered = html(source);
    expect(rendered).toContain("<video");
    expect(rendered).toContain("https://example.com/clip.mp4");
  });

  it("does not throw for a block dropped but never configured", () => {
    // The Video block ships without a `videoId` on purpose — hardcoding a real
    // third party's id would risk serving whatever it later points at. So the
    // unconfigured state has to degrade, not crash.
    const editor = headless({ withPlugin: true });
    expect(() =>
      editor.addComponents({
        type: "video",
        provider: "ytnc",
        rel: 0,
        modestbranding: 1,
        classes: ["w-full", "aspect-video"],
      } as never),
    ).not.toThrow();

    expect(() => html(editor)).not.toThrow();
    expect(html(editor)).toContain("<iframe");
  });

  /**
   * Guards the AI generator's validator against rejecting a legitimate block.
   * `video` is a GrapesJS *core* type, so it is renderable without any plugin
   * registering it — but that is exactly the kind of fact that gets "tidied" out
   * of an allowlist by someone who cannot find where it is registered.
   */
  it("is on the renderable allowlist", () => {
    const pages = [
      {
        component: {
          type: "wrapper",
          components: [{ type: "video", provider: "ytnc", videoId: "abc" }],
        },
      },
    ];

    expect(findUnrenderableTypes(pages)).toEqual([]);
  });
});

describe("self-hosted media", () => {
  const mediaEditor = (props: object = {}): Editor => {
    const editor = headless({ withPlugin: true });
    editor.addComponents({
      type: "video",
      provider: "so",
      ...props,
    } as never);
    return editor;
  };

  const media = (editor: Editor) =>
    editor.getWrapper()!.components().at(0)!;

  /**
   * The premise the whole feature rests on, asserted rather than assumed: unlike
   * an embed, a self-hosted video's `src` *does* survive to the published page
   * on its own, which is why `EMBED_URL_BUILDER` deliberately has no `so` entry.
   */
  it("publishes its own src without help", () => {
    const editor = mediaEditor({ src: "/media/song.mp3" });
    expect(html(editor)).toContain('src="/media/song.mp3"');
  });

  it("offers the mode switch and the picker, for `so` only", () => {
    const names = (editor: Editor) =>
      media(editor)
        .get("traits")!
        .map((trait: { get: (key: string) => unknown }) => trait.get("name"));

    expect(names(mediaEditor())).toEqual(
      expect.arrayContaining(["provider", "mediaMode", "pick", "src"]),
    );

    // A YouTube embed has no file to pick and no audio-only mode. Core rebuilds
    // the list on `change:provider`, so this also proves the override survives
    // the switch rather than being a one-shot at construction.
    const embed = mediaEditor();
    media(embed).set("provider", "ytnc");
    expect(names(embed)).not.toContain("mediaMode");
    expect(names(embed)).not.toContain("pick");
  });

  /**
   * The mode *is* the visibility, so it is the one thing re-derived on load — a
   * definition that only says `mediaMode: "audio"` has to come out hidden.
   */
  it("derives visibility from the mode on construction", () => {
    expect(media(mediaEditor({ mediaMode: "audio" })).getClasses()).toContain(
      "hidden",
    );
    expect(media(mediaEditor({ mediaMode: "video" })).getClasses()).not.toContain(
      "hidden",
    );
  });

  it("applies a playback preset when the designer switches mode", () => {
    const editor = mediaEditor({ mediaMode: "audio" });
    const node = media(editor);

    node.set("mediaMode", "video");
    expect(node.getClasses()).not.toContain("hidden");
    // A background film autoplays, which a browser only permits when muted.
    expect(node.get("muted")).toBe(true);
    expect(node.get("loop")).toBe(true);

    node.set("mediaMode", "both");
    // Sound the guest chose to hear: controls on, and never autoplaying.
    expect(node.get("muted")).toBe(false);
    expect(node.get("controls")).toBe(true);
    expect(node.get("autoplay")).toBe(false);
  });

  it("narrows the picker to what the node can play", () => {
    expect(assetTypesFor(media(mediaEditor({ mediaMode: "audio" })))).toEqual([
      "audio",
    ]);
    expect(assetTypesFor(media(mediaEditor({ mediaMode: "video" })))).toEqual([
      "video",
    ]);
    expect(assetTypesFor(media(mediaEditor({ mediaMode: "both" })))).toEqual([
      "audio",
      "video",
    ]);

    // An embed has nothing to pick — `undefined` is what the drawer reads as
    // "no opinion", so refusing here is what keeps the button off it.
    const embed = mediaEditor();
    media(embed).set("provider", "ytnc");
    expect(assetTypesFor(media(embed))).toBeUndefined();
  });
});

/**
 * `src` lives in exactly one place — the model prop — and survives a save/load
 * round trip for every provider.
 *
 * These are round-trip tests rather than single-render ones on purpose. The bug
 * they pin was invisible in a single render: `ComponentImage.getAttrToHTML` reads
 * the prop and wins *within* a session, while `ComponentImage`'s constructor
 * copies `attributes.src` over the prop on the way *in*. So only a reload can
 * tell the two apart, and only a reload showed a designer's self-hosted clip
 * coming back as a YouTube embed.
 */
describe("pointing a self-hosted media node at a file", () => {
  /**
   * The picker route for the cover block's background music, asserted end to end.
   *
   * This was written while chasing a report that the cover's audio node could not
   * be given a file. **The route turned out to be intact** — the flags, the button,
   * the command, the type filter and the apply are all present and all work — so
   * these tests document a working chain rather than fix a broken one. They are
   * kept because two links in it had no coverage at all, and because the next
   * person to read that report should be able to rule the model layer out in one
   * test run instead of an afternoon.
   *
   * ⚠️ The flags ride on **`getSourceTraits`**, not on `model.defaults.traits`:
   * `ComponentVideo.updateTraits()` does `this.set({ traits })` from that method in
   * the constructor and again on every `change:provider`, so defaults would be
   * replaced before anyone saw them. That is also why the provider round-trip
   * below is worth asserting.
   */
  const withDataSources = (props: object = {}): Component => {
    const editor = grapesjs.init({
      headless: true,
      ...HEADLESS_RENDER_OPTIONS,
      plugins: [GjsPluginVideoEmbed, GjsDataSourcePlugin],
    } as never);
    editor.addComponents({ type: "video", provider: "so", ...props } as never);
    return editor.getWrapper()!.components().at(0)!;
  };

  const srcTrait = (component: Component) =>
    component.getTraits().find((trait) => trait.get("name") === "src")!;

  it("offers the picker and the bind button on the cover's audio node", () => {
    // The definition from `cover-block.tsx`, verbatim in the parts that matter —
    // including the `hidden` class, which is why there is no canvas double-click
    // to fall back on and the trait row is the only route.
    const audio = withDataSources({
      mediaMode: "audio",
      attributes: { "data-gjs-name": "audio", class: "media-player hidden" },
    });

    expect(srcTrait(audio).get("canPickAsset" as never)).toBe(true);
    expect(srcTrait(audio).get("canRef" as never)).toBe(true);
  });

  it("keeps the flags across a provider round-trip, which defaults could not", () => {
    // The reason `getSourceTraits` is the seam: `updateTraits` rebuilds the list
    // on every `change:provider`, so anything set on `defaults.traits` is lost.
    const media = withDataSources({ mediaMode: "video" });
    media.set("provider", "yt" as never);
    media.set("provider", "so" as never);

    expect(srcTrait(media).get("canPickAsset" as never)).toBe(true);
  });

  it("gives an embed no src trait at all — there is no file to pick", () => {
    const embed = withDataSources({});
    embed.set("provider", "ytnc" as never);

    expect(
      embed.getTraits().find((trait) => trait.get("name") === "src"),
    ).toBeUndefined();
  });
});

describe("one source of truth for src", () => {
  /** Save, then load that JSON into a fresh editor — as publishing does. */
  const reload = (editor: Editor): Editor =>
    headless({
      projectData: JSON.parse(JSON.stringify(editor.getProjectData())),
      withPlugin: true,
    });

  const authored = (props: object): Editor => {
    const editor = headless({ withPlugin: true });
    editor.addComponents({ type: "video", ...props } as never);
    return editor;
  };

  /** One row per source type the block offers. */
  const PROVIDERS = [
    {
      label: "YouTube",
      props: { provider: "yt", videoId: "dQw4w9WgXcQ" },
      tag: "<iframe",
      url: "www.youtube.com/embed/dQw4w9WgXcQ",
    },
    {
      label: "YouTube no-cookie",
      props: { provider: "ytnc", videoId: "dQw4w9WgXcQ" },
      tag: "<iframe",
      url: "www.youtube-nocookie.com/embed/dQw4w9WgXcQ",
    },
    {
      label: "Vimeo",
      props: { provider: "vi", videoId: "76979871" },
      tag: "<iframe",
      url: "player.vimeo.com/video/76979871",
    },
    {
      label: "HTML5 self-hosted",
      props: { provider: "so", src: "https://cdn.example.com/clip.mp4" },
      tag: "<video",
      url: "https://cdn.example.com/clip.mp4",
    },
  ];

  it.each(PROVIDERS)("survives a save and reload — $label", (row) => {
    const rendered = html(reload(authored(row.props)));
    expect(rendered).toContain(row.tag);
    expect(rendered).toContain(row.url);
  });

  it.each(PROVIDERS)("keeps src off the attributes — $label", (row) => {
    const video = authored(row.props).getWrapper()!.components().at(0)!;

    // The prop, yes; `attributes.src`, never. An attribute is the shape that
    // wins on reload, so its absence is the invariant, not an implementation
    // detail.
    expect(String(video.get("src"))).toContain(row.url);
    expect(video.get("attributes")).not.toHaveProperty("src");
  });

  /**
   * The reported bug, end to end.
   *
   * The Video block seeds `provider: "ytnc"`, so `component:add` resolves a
   * YouTube URL before the designer has touched anything. Switching to
   * self-hosted and picking a file then has to leave *no* trace of it.
   */
  it("does not resurrect a YouTube URL under a self-hosted video", () => {
    const editor = authored({
      provider: "ytnc",
      rel: 0,
      modestbranding: 1,
      classes: ["w-full", "aspect-video"],
    });
    const video = editor.getWrapper()!.components().at(0)!;

    // What the designer does: switch the provider trait, then Choose file.
    video.set("provider" as never, "so" as never);
    video.set("src" as never, "https://cdn.example.com/clip.mp4" as never);

    const rendered = html(reload(editor));
    expect(rendered).toContain("<video");
    expect(rendered).toContain("https://cdn.example.com/clip.mp4");
    expect(rendered).not.toContain("youtube");
    expect(rendered).not.toContain("youtube-nocookie");
  });

  /**
   * Vimeo's `color` feeds `getVimeoSrc` but had no `component:update:color`
   * listener, so the canvas repainted (its view watches `change:color`) while the
   * saved URL kept the old value.
   */
  it("re-resolves the URL when Vimeo's color changes", () => {
    const editor = authored({ provider: "vi", videoId: "76979871" });
    const video = editor.getWrapper()!.components().at(0)!;

    video.set("color" as never, "FF0000" as never);

    expect(html(reload(editor))).toContain("color=FF0000");
  });

  /**
   * A bound `src` is a resolver object. Writing a plain string over it destroys
   * the watcher for good, so `resolveEmbedSrc` has to leave it alone even though
   * the provider says there is a URL to build.
   */
  it("leaves a bound src bound", () => {
    const editor = authored({
      provider: "so",
      src: { type: "data-variable", path: "couple.video", defaultValue: "" },
    });

    expect(JSON.stringify(editor.getProjectData())).toContain("data-variable");
  });
});

/**
 * The canvas view's *shape*, as far as node can see it.
 *
 * The behaviour — an element that is the media element, rebuilt when the provider
 * switches tags — needs a real DOM and is verified in the app. What is worth
 * pinning here is the two facts that are easy to break from a distance and
 * invisible until someone opens the editor.
 */
describe("the canvas element is the published element", () => {
  const videoView = (plugins: unknown[]) =>
    (
      grapesjs.init({
        headless: true,
        ...HEADLESS_RENDER_OPTIONS,
        plugins,
      } as never).Components.getType("video") as unknown as {
        view: { prototype: Record<string, unknown> };
      }
    ).view.prototype;

  /**
   * Core pins `tagName` to `'div'` and appends the media element inside it, which
   * is the wrapper the published page never had.
   */
  it("answers with the model's own tag, not a div", () => {
    const tagName = videoView([GjsPluginVideoEmbed]).tagName as (
      this: unknown,
    ) => string;

    expect(tagName.call({ model: { get: () => "iframe" } })).toBe("iframe");
    expect(tagName.call({ model: { get: () => "video" } })).toBe("video");
  });

  /**
   * `updateSrc` belongs to `DataSources/grapesjs-plugin.ts`, which resolves a
   * bound `src` before writing it. Defining it here too would mean whichever
   * plugin registered last silently won — and if this one won, a data-bound video
   * would render its resolver object stringified.
   */
  it("leaves updateSrc to the DataSources plugin", () => {
    const proto = videoView([GjsPluginVideoEmbed]);

    expect(Object.prototype.hasOwnProperty.call(proto, "updateSrc")).toBe(false);
    // The ones it does own, so the assertion above cannot pass by accident.
    expect(Object.prototype.hasOwnProperty.call(proto, "tagName")).toBe(true);
    expect(Object.prototype.hasOwnProperty.call(proto, "updateVideo")).toBe(true);
  });
});

/**
 * The canvas sheet, asserted as text. The cascade is not observable in node, but
 * what regresses is the wording — and each of these is a rule ADR 0022 requires.
 */
describe("the video canvas sheet", () => {
  it("is layered and zero-specificity, so a designer can beat it", () => {
    expect(VIDEO_CANVAS_CSS).toContain("@layer theme, base, components, utilities;");
    expect(VIDEO_CANVAS_CSS).toContain(":where(iframe[data-gjs-type=\"video\"])");
    expect(VIDEO_CANVAS_CSS).toContain("pointer-events: none");
  });

  /**
   * A `<video>` is a normal element in the frame's document and stays clickable.
   * Only a cross-origin embed swallows the events the wrapper used to catch.
   */
  it("does not disable pointer events on a self-hosted video", () => {
    expect(VIDEO_CANVAS_CSS).not.toContain("video[data-gjs-type");
  });

  /**
   * It rides `canvasCss`, and `HEADLESS_RENDER_OPTIONS` carries no `canvasCss` at
   * all — which is what keeps this sheet, and the five beside it, off a published
   * page.
   */
  it("cannot reach a published page", () => {
    expect(HEADLESS_RENDER_OPTIONS).not.toHaveProperty("canvasCss");
  });
});

/**
 * Autoplay, which is two attributes and not one.
 *
 * A designer ticked Autoplay on a background video and got a silent still frame
 * on the published page. `autoplay` was there; `muted` was not, and no browser
 * will autoplay audible media. `playsinline` was missing too, which is the same
 * failure again on iOS — and invitations are read on phones.
 */
describe("autoplay", () => {
  const authored = (props: object): Editor => {
    const editor = headless({ withPlugin: true });
    editor.addComponents({ type: "video", ...props } as never);
    return editor;
  };

  const video = (editor: Editor) => editor.getWrapper()!.components().at(0)!;

  it("mutes a self-hosted video when autoplay is switched on", () => {
    const editor = authored({ provider: "so", src: "/clip.mp4" });
    const node = video(editor);
    expect(node.get("muted")).toBeFalsy();

    // The trait, as the designer ticks it.
    node.set("autoplay" as never, true as never);

    expect(node.get("muted")).toBe(true);
    expect(html(editor)).toContain("autoplay");
    expect(html(editor)).toContain("muted");
  });

  /**
   * One direction only. The impossible combination is gone the moment autoplay
   * is off, so the choice goes back to the designer — forcing `muted` back to
   * `false` would undo an edit they can see in the panel.
   */
  it("leaves muted alone when autoplay is switched off again", () => {
    const node = video(authored({ provider: "so", src: "/clip.mp4" }));
    node.set("autoplay" as never, true as never);
    node.set("autoplay" as never, false as never);

    expect(node.get("muted")).toBe(true);
  });

  /**
   * An embed needs the same coupling, spelled differently. `getYoutubeSrc` reads
   * the `muted` **prop** to decide whether to write `&mute=1`, so without this
   * the URL came out `?&autoplay=1` and YouTube refused it exactly as a
   * `<video>` would.
   */
  it("mutes an embed too, through its URL", () => {
    const editor = authored({ provider: "ytnc", videoId: "dQw4w9WgXcQ" });
    const node = video(editor);
    node.set("autoplay" as never, true as never);

    expect(node.get("muted")).toBe(true);
    expect(String(node.get("src"))).toContain("autoplay=1");
    expect(String(node.get("src"))).toContain("mute=1");
    // The prop drives the URL; it is not an attribute on a frame.
    expect(node.get("attributes")).not.toHaveProperty("muted");
  });

  it("mutes a vimeo embed through its own parameter name", () => {
    const node = video(authored({ provider: "vi", videoId: "76979871" }));
    node.set("autoplay" as never, true as never);

    expect(String(node.get("src"))).toContain("muted=1");
  });

  /**
   * Without this, iOS Safari refuses *inline* playback and takes over the screen
   * — so a muted background loop still does not run on an iPhone.
   */
  it("publishes playsinline on a self-hosted video", () => {
    expect(html(authored({ provider: "so", src: "/clip.mp4" }))).toContain(
      "playsinline",
    );
  });

  /**
   * Core seeds `allowfullscreen` on every `ComponentVideo` for the benefit of an
   * embed iframe. On a `<video>` it does nothing, and it had been shipping on
   * every self-hosted node.
   */
  it("drops the allowfullscreen core seeds on a video element", () => {
    const rendered = html(authored({ provider: "so", src: "/clip.mp4" }));

    expect(rendered).toContain("<video");
    expect(rendered).not.toContain("allowfullscreen");
  });

  /**
   * `&autoplay=1` in the URL is inert on its own: Chrome's default allowlist for
   * the autoplay permission is `self`, so a cross-origin frame needs the page to
   * delegate it. No `Permissions-Policy` header exists in the app either.
   */
  it.each(["yt", "ytnc", "vi"])("delegates autoplay to a %s iframe", (provider) => {
    const rendered = html(authored({ provider, videoId: "dQw4w9WgXcQ" }));

    expect(rendered).toContain("<iframe");
    expect(rendered).toMatch(/allow="[^"]*autoplay/);
    // The embed keeps the attribute that is meaningful on a frame.
    expect(rendered).toContain("allowfullscreen");
  });

  /** A capability handed to a third party stays as small as it can be. */
  it("delegates nothing beyond autoplay and fullscreen", () => {
    const rendered = html(authored({ provider: "ytnc", videoId: "abc" }));
    const allow = /allow="([^"]*)"/.exec(rendered)?.[1] ?? "";

    expect(allow.split(";").map((p) => p.trim()).sort()).toEqual([
      "autoplay",
      "fullscreen",
    ]);
  });
});
