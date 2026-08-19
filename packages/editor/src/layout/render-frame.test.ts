import { describe, expect, it } from "vitest";
import { renderProjectData } from "../render/render-project-data";
import { collectLayoutAssets } from "./collect";

/**
 * The contract that makes the mode wrapper state rather than a project key:
 * `ComponentWrapper.toHTML` emits the wrapper as the outer element with its own
 * attributes, so the mode reaches the published page with no wiring — and
 * `collectLayoutAssets` can read the whole configuration back out of the markup.
 *
 * If this ever fails, the frame silently stops reaching published pages while
 * still working on the canvas, which is the failure mode nobody notices until a
 * customer opens their own invitation on a laptop.
 */
const project = (attributes: Record<string, string>) => ({
  pages: [
    {
      frames: [
        {
          component: {
            type: "wrapper",
            attributes,
            // Definition objects, never an HTML string: GrapesJS parses a
            // string through `DOMParser`, which does not exist in node.
            components: [{ tagName: "section", attributes: { id: "hero" } }],
          },
        },
      ],
    },
  ],
  styles: [],
});

const render = (attributes: Record<string, string>) =>
  renderProjectData(project(attributes) as never, {
    plugins: [],
    env: "production",
  });

describe("the frame mode reaches the published page", () => {
  it("emits the wrapper's layout attributes onto the outer element", () => {
    const { html } = render({
      "data-srg-layout": "frame",
      "data-srg-frame": "w:390,radius:16",
      "data-srg-frame-color": "#223344",
    });

    expect(html).toContain('data-srg-layout="frame"');

    const assets = collectLayoutAssets(html);
    expect(assets).not.toBeNull();
    expect(assets!.css).toContain("width: min(100%, 390px)");
    expect(assets!.css).toContain("border-radius: 16px");
    expect(assets!.css).toContain("background-color: #223344");
  });

  it("leaves a responsive project with nothing to collect", () => {
    const { html } = render({});
    expect(html).not.toContain("data-srg-layout");
    expect(collectLayoutAssets(html)).toBeNull();
  });
});
