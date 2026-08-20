import { describe, expect, it } from "vitest";
import grapesjs, { type Editor } from "grapesjs";
import { HEADLESS_RENDER_OPTIONS } from "../components/Editor/constants/default-options";
import { GjsPluginVideoEmbed } from "../plugins/VideoEmbed/grapesjs-plugin";
import { normalizeVideoSrc } from "./normalize-video-src";

/**
 * The four rows of the repair, table-tested, plus the end-to-end proof that a
 * document already saved in the broken shape publishes correctly once it runs.
 *
 * This has to happen before `grapesjs.init`: `ComponentVideo` extends
 * `ComponentImage`, whose constructor copies `attributes.src` over the `src`
 * prop, so once a `Component` exists the designer's file is already gone.
 */

const YTNC = "https://www.youtube-nocookie.com/embed/?&rel=0&modestbranding=1";
const CLIP = "https://cdn.example.com/clip.mp4";

const RESOLVER = { type: "data-variable", path: "couple.video", defaultValue: "" };

const project = (component: unknown) => ({
  pages: [{ frames: [{ component: { type: "wrapper", components: [component] } }] }],
});

type Node = {
  type?: string;
  provider?: string;
  src?: unknown;
  muted?: unknown;
  autoplay?: unknown;
  attributes?: Record<string, unknown>;
};

const firstNode = (data: unknown): Node =>
  (data as { pages: [{ frames: [{ component: { components: Node[] } }] }] })
    .pages[0].frames[0].component.components[0]!;

const repair = (component: unknown): Node =>
  firstNode(normalizeVideoSrc(project(component)));

describe("normalizeVideoSrc", () => {
  /**
   * Row 2 of the table — promote, not delete. A document saved by the old plugin
   * may hold the whole URL in the attribute and an empty `videoId`, and
   * `ComponentVideo`'s constructor recovers `videoId` and the query parameters
   * from the prop via `parseFromSrc`. Deleting would lose the video.
   */
  it("promotes an embed provider's attribute to the prop", () => {
    const node = repair({
      type: "video",
      provider: "vi",
      attributes: { src: "https://player.vimeo.com/video/76979871?" },
    });

    expect(node.src).toBe("https://player.vimeo.com/video/76979871?");
    expect(node.attributes).not.toHaveProperty("src");
  });

  /**
   * Row 3 — the reported bug. The block seeds `provider: "ytnc"`, so the seed URL
   * was baked into the attribute before the designer switched to self-hosted and
   * picked a file.
   */
  it("drops the stale seed from a self-hosted video that has a file", () => {
    const node = repair({
      type: "video",
      provider: "so",
      src: CLIP,
      attributes: { allowfullscreen: "allowfullscreen", src: YTNC },
    });

    expect(node.src).toBe(CLIP);
    expect(node.attributes).not.toHaveProperty("src");
    expect(node.attributes).toHaveProperty("allowfullscreen");
  });

  /** `provider` is absent when it equals core's default, which *is* `so`. */
  it("treats an absent provider as self-hosted", () => {
    const node = repair({ type: "video", src: CLIP, attributes: { src: YTNC } });

    expect(node.src).toBe(CLIP);
    expect(node.attributes).not.toHaveProperty("src");
  });

  /**
   * Row 4a — nobody ever finished configuring this node. A YouTube URL inside a
   * `<video src>` is not playable, so keeping it would only look like a source.
   */
  it("clears an embed seed left on a self-hosted video with no file", () => {
    const node = repair({
      type: "video",
      provider: "so",
      src: "",
      attributes: { src: YTNC },
    });

    expect(node.src).toBeUndefined();
    expect(node.attributes).not.toHaveProperty("src");
  });

  /** Row 4b — hand-authored or generated JSON, where the attribute is the file. */
  it("promotes a hand-authored attribute on a self-hosted video", () => {
    const node = repair({ type: "video", provider: "so", attributes: { src: CLIP } });

    expect(node.src).toBe(CLIP);
    expect(node.attributes).not.toHaveProperty("src");
  });

  /**
   * Row 1 — a `data-variable` binding is unrecoverable once overwritten, which is
   * precisely what the constructor copy would do to it.
   */
  it("never writes a string over a bound src", () => {
    const node = repair({
      type: "video",
      provider: "so",
      src: RESOLVER,
      attributes: { src: CLIP },
    });

    expect(node.src).toEqual(RESOLVER);
    expect(node.attributes).not.toHaveProperty("src");
  });

  it("leaves a video that was saved correctly untouched", () => {
    const data = project({ type: "video", provider: "so", src: CLIP });

    // Same identity, not merely equal: both callers memoize upstream and a new
    // object would re-run an editor init for nothing.
    expect(normalizeVideoSrc(data)).toBe(data);
  });

  it("is idempotent", () => {
    const once = normalizeVideoSrc(
      project({ type: "video", provider: "so", src: CLIP, attributes: { src: YTNC } }),
    );
    expect(normalizeVideoSrc(once)).toBe(once);
  });

  it("reaches nested components and symbols", () => {
    const video = { type: "video", provider: "so", src: CLIP, attributes: { src: YTNC } };
    const repaired = normalizeVideoSrc({
      pages: [
        {
          frames: [
            {
              component: {
                type: "wrapper",
                components: [{ tagName: "section", components: [video] }],
              },
            },
          ],
        },
      ],
      symbols: [{ type: "video", provider: "so", src: CLIP, attributes: { src: YTNC } }],
    }) as {
      pages: [{ frames: [{ component: { components: [{ components: Node[] }] } }] }];
      symbols: Node[];
    };

    expect(
      repaired.pages[0].frames[0].component.components[0]!.components[0]!.attributes,
    ).not.toHaveProperty("src");
    expect(repaired.symbols[0]!.attributes).not.toHaveProperty("src");
  });

  /**
   * The whole point, asserted against a real render rather than the JSON: a
   * document already saved in the broken shape publishes the designer's file.
   */
  it("makes an already-saved broken document publish its own file", () => {
    const broken = project({
      type: "video",
      provider: "so",
      src: CLIP,
      attributes: { allowfullscreen: "allowfullscreen", src: YTNC },
      classes: ["w-full", "aspect-video"],
    });

    const render = (data: object): string => {
      const editor: Editor = grapesjs.init({
        headless: true,
        ...HEADLESS_RENDER_OPTIONS,
        projectData: data,
        plugins: [GjsPluginVideoEmbed],
      } as never);
      return editor.getHtml({ asDocument: false, tag: "div", keepInlineStyle: true });
    };

    // Unrepaired, for contrast: the constructor copy has already won.
    expect(render(broken)).toContain("youtube-nocookie");

    const repaired = render(normalizeVideoSrc(broken));
    expect(repaired).toContain("<video");
    expect(repaired).toContain(CLIP);
    expect(repaired).not.toContain("youtube");
  });
});

/**
 * The second repair: `autoplay` with no `muted`.
 *
 * Reported against a real template — a full-bleed background video with Autoplay
 * ticked that never played. `MEDIA_MODE_PRESET.video` would have set `muted`, but
 * it runs only when a designer *switches* the "Plays as" mode and `video` is the
 * default, so anyone who accepted the default and ticked Autoplay by hand saved
 * exactly this shape.
 */
describe("normalizeVideoSrc — autoplay implies muted", () => {
  it("mutes a self-hosted video that autoplays", () => {
    const node = repair({ type: "video", src: CLIP, autoplay: true });

    expect(node).toMatchObject({ autoplay: true, muted: true });
  });

  /**
   * `false` and absent mean the same thing: `avoidDefaults: true` strips a prop
   * equal to its default on save, and core's default for `muted` is `false`.
   */
  it("mutes one that stored muted: false explicitly", () => {
    expect(repair({ type: "video", src: CLIP, autoplay: true, muted: false }))
      .toMatchObject({ muted: true });
  });

  /** An embed reads `muted` too — `getYoutubeSrc` turns it into `&mute=1`. */
  it("mutes an embed that autoplays", () => {
    expect(repair({ type: "video", provider: "ytnc", videoId: "abc", autoplay: true }))
      .toMatchObject({ muted: true });
  });

  it("leaves a video that does not autoplay alone", () => {
    const data = project({ type: "video", src: CLIP, controls: true });
    expect(normalizeVideoSrc(data)).toBe(data);
  });

  it("leaves an already-muted autoplaying video alone", () => {
    const data = project({ type: "video", src: CLIP, autoplay: true, muted: true });
    expect(normalizeVideoSrc(data)).toBe(data);
  });

  /**
   * The two repairs are independent — this node needs the second and not the
   * first, which is the case that would have been missed had `needsRepair` kept
   * testing only for `attributes.src`. Without agreement between the scan and the
   * mutation, `normalizeVideoSrc` returns its input untouched and the repair
   * silently never runs.
   */
  it("runs even when there is no stale src attribute to repair", () => {
    const data = project({ type: "video", src: CLIP, autoplay: true });
    expect(normalizeVideoSrc(data)).not.toBe(data);
  });

  it("applies both repairs to one node", () => {
    const node = repair({
      type: "video",
      provider: "so",
      src: CLIP,
      autoplay: true,
      attributes: { src: YTNC },
    });

    expect(node.src).toBe(CLIP);
    expect(node.attributes).not.toHaveProperty("src");
    expect(node.muted).toBe(true);
  });

  it("is idempotent", () => {
    const once = normalizeVideoSrc(project({ type: "video", src: CLIP, autoplay: true }));
    expect(normalizeVideoSrc(once)).toBe(once);
  });

  /**
   * The reported bug, end to end: the node exactly as it is stored in
   * `templates.data` for `romeo-and-juliet-09_ie`, rendered before and after.
   *
   * The `before` half is the point — `autoplay` alone is what shipped, and it is
   * inert. A test that only asserted the repaired output would pass just as well
   * if the repair did nothing and the browser were at fault.
   */
  it("makes the reported template's background video playable", () => {
    const stored = {
      type: "video",
      rel: 0,
      modestbranding: 1,
      src: "/api/media/file/hansen-kezia-720-_XMog0Uz8QSF.mp4",
      loop: true,
      autoplay: true,
      controls: false,
      sources: [],
      classes: ["w-full", "h-full", "object-cover"],
      attributes: { id: "iitih", allowfullscreen: "allowfullscreen" },
    };

    const render = (data: object): string => {
      const editor: Editor = grapesjs.init({
        headless: true,
        ...HEADLESS_RENDER_OPTIONS,
        projectData: data,
        plugins: [GjsPluginVideoEmbed],
      } as never);
      return editor.getHtml({ asDocument: false, tag: "div", keepInlineStyle: true });
    };

    // Unrepaired: `autoplay` with nothing to make it legal.
    const before = render(project(stored));
    expect(before).toContain("autoplay");
    expect(before).not.toMatch(/\smuted/);

    const after = render(normalizeVideoSrc(project(stored)));
    expect(after).toContain("autoplay");
    expect(after).toMatch(/\smuted/);
    expect(after).toContain("playsinline");
    // Meaningless on a `<video>`, and core seeds it on every one.
    expect(after).not.toContain("allowfullscreen");
  });
});
