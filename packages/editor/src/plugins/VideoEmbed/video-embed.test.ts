import { describe, expect, it } from "vitest";
import grapesjs, { type Editor } from "grapesjs";
import { HEADLESS_RENDER_OPTIONS } from "../../components/Editor/constants/default-options";
import { findUnrenderableTypes } from "../../spec/component-types";
import { GjsPluginVideoEmbed } from "./grapesjs-plugin";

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
