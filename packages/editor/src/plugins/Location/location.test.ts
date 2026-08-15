import { describe, expect, it } from "vitest";
import grapesjs, { type Component, type Editor } from "grapesjs";
import { HEADLESS_RENDER_OPTIONS } from "../../components/Editor/constants/default-options";
import { renderProjectData } from "../../render/render-project-data";
import { GjsPluginLocationBlock } from "./grapesjs-plugin";
import { PluginLocationBlock } from "./index";
import { directionsUrl, mapEmbedUrl } from "./map-urls";

/**
 * The real plugin object, not a bare `{ plugin }` literal: `renderProjectData` filters
 * through `pluginsForEnv`, which defaults a plugin with no `environments` to
 * `["editor"]` — so a literal would be silently excluded from a production render and
 * the block would come back as an empty div.
 */
const renderAt = (
  projectData: unknown,
  contentValues: Record<string, unknown> | null = null,
) =>
  renderProjectData(projectData as never, {
    plugins: [PluginLocationBlock],
    env: "production",
    contentValues,
  });

/** Depth-first lookup by attribute — `find()` does not resolve attribute selectors. */
const byHook = (root: Component, hook: string): Component | undefined => {
  for (const child of root.components().models) {
    if (child.getAttributes()["data-loc"] === hook) return child;
    const nested = byHook(child, hook);
    if (nested) return nested;
  }
  return undefined;
};

const headless = (): Editor =>
  grapesjs.init({
    headless: true,
    ...HEADLESS_RENDER_OPTIONS,
    plugins: [GjsPluginLocationBlock],
  } as never);

const dropLocation = (editor: Editor): Component => {
  const wrapper = editor.Pages.getSelected()!.getMainComponent();
  const [block] = wrapper.append({ type: "srg-comp-location-1" });
  return block!;
};

describe("map URLs", () => {
  describe("mapEmbedUrl", () => {
    it("encodes the address", () => {
      /**
       * The reason this block does not use GrapesJS's core `map`: its own `getMapUrl`
       * omits the encoding entirely, so an Indonesian venue line containing `&`
       * silently truncates its own query.
       */
      const url = mapEmbedUrl("Jl. Merdeka & Sudirman #12, Jakarta");
      expect(url).toContain("Jl.%20Merdeka%20%26%20Sudirman%20%2312");
      // Four parameters — `q`, `z`, `t`, `output` — so exactly three separators. An
      // unencoded `&` from the address would add a fourth and truncate the query.
      expect(url.split("&")).toHaveLength(4);
    });

    it("carries output=embed, which is what avoids needing an API key", () => {
      expect(mapEmbedUrl("Hotel Mulia")).toContain("output=embed");
    });

    it("defaults a missing or nonsense zoom rather than emitting z=NaN", () => {
      expect(mapEmbedUrl("Hotel Mulia", Number.NaN)).toContain("&z=16");
      expect(mapEmbedUrl("Hotel Mulia", 0)).toContain("&z=16");
      expect(mapEmbedUrl("Hotel Mulia", 18)).toContain("&z=18");
    });

    it("accepts only Google's two map-type letters", () => {
      expect(mapEmbedUrl("Hotel Mulia", 16, "w")).toContain("&t=w");
      expect(mapEmbedUrl("Hotel Mulia", 16, "nonsense")).toContain("&t=q");
    });

    it("returns empty for no address, so the caller can go quiet", () => {
      expect(mapEmbedUrl("")).toBe("");
      expect(mapEmbedUrl("   ")).toBe("");
    });
  });

  describe("directionsUrl", () => {
    it("prefers a designer-supplied place link over a text search", () => {
      // A venue's own share link resolves to the *place*, with its photos and hours —
      // a better destination than a search for its name.
      expect(directionsUrl("Hotel Mulia", "https://maps.app.goo.gl/abc")).toBe(
        "https://maps.app.goo.gl/abc",
      );
    });

    it("falls back to a directions search for the address", () => {
      expect(directionsUrl("Hotel Mulia, Jakarta")).toBe(
        "https://www.google.com/maps/dir/?api=1&destination=Hotel%20Mulia%2C%20Jakarta",
      );
    });

    it("returns empty when there is neither", () => {
      expect(directionsUrl("", "")).toBe("");
      expect(directionsUrl("   ")).toBe("");
    });
  });
});

describe("srg-comp-location-1", () => {
  it("drops with a venue, an address, a map frame and a directions link", () => {
    const editor = headless();
    dropLocation(editor);
    const html = editor.getHtml();

    for (const hook of ["venue", "address", "map-frame", "map", "map-consent", "directions"]) {
      expect(html).toContain(`data-loc="${hook}"`);
    }
  });

  /**
   * ⚠️ THE PRIVACY DEFAULT, asserted on the wire.
   *
   * This is what makes the claim on `/privacy-policy` checkable: a published invitation
   * carrying this block makes **no request to Google** until a guest taps. If this test
   * fails, that page has become a misrepresentation and must change in the same commit.
   */
  it("publishes no Google URL at all until a guest asks", () => {
    const { html } = renderAt({
      pages: [
        {
          frames: [
            {
              component: {
                type: "wrapper",
                components: [
                  { type: "srg-comp-location-1", address: "Hotel Mulia, Jakarta" },
                ],
              },
            },
          ],
        },
      ],
    });

    /**
     * Asserted against the **markup**, not the whole document: the script body
     * legitimately contains the URL template as a string, and a string in a script is
     * not a request. What matters is that nothing the browser fetches on load points
     * at Google — i.e. the iframe ships with no `src`.
     */
    const markup = html.split("<script")[0]!;

    expect(markup).toContain('data-loc="map"');
    expect(markup).not.toContain("maps.google.com");
    expect(markup).not.toMatch(/data-loc="map"[^>]*\ssrc=/);
  });

  it("ships the iframe with no-referrer, authored rather than scripted", () => {
    // The page URL is a capability when it carries `?to=`, and no `Referrer-Policy`
    // header is configured — so this has to hold even if the script never runs.
    const editor = headless();
    dropLocation(editor);
    expect(editor.getHtml()).toMatch(/data-loc="map"[^>]*referrerpolicy="no-referrer"/);
  });

  it("ships the outbound link with noreferrer", () => {
    const editor = headless();
    dropLocation(editor);
    expect(editor.getHtml()).toMatch(
      /data-loc="directions"[\s\S]*?rel="noopener noreferrer"/,
    );
  });

  it("ships the directions link with no href", () => {
    // Computed at runtime from the resolved address; a seeded `href="#"` would be a
    // dead link on a page whose JS has not run.
    const editor = headless();
    dropLocation(editor);
    expect(editor.getHtml()).not.toMatch(/data-loc="directions"[^>]*href=/);
  });

  it("keeps the map frame untyped, so it is never claimed as a core map", () => {
    /**
     * `ComponentMap.isComponent` claims any `iframe` whose `src` matches
     * `maps.google.com`, and `parseFromSrc` then rewrites `address`/`zoom`/`mapType`
     * from the URL — silently undoing the designer's traits. The frame must stay a
     * plain `default` component and the script must write `src` on the element only.
     */
    const editor = headless();
    const block = dropLocation(editor);
    const frame = byHook(block, "map")!;

    expect(frame.get("type")).not.toBe("map");
    expect(frame.getAttributes().src).toBeUndefined();
  });

  it("resolves a bound address into the published HTML", () => {
    const ADDRESS = "Gedung Serbaguna, Jl. Kenanga 4, Bandung";

    const { html } = renderAt(
      {
        dataSources: [
          {
            id: "content",
            records: [{ id: "values" }],
            schema: {
              venueAddress: { type: "string", control: "text", label: "Alamat" },
            },
          },
        ],
        pages: [
          {
            frames: [
              {
                component: {
                  type: "wrapper",
                  components: [
                    {
                      type: "srg-comp-location-1",
                      // What the bind picker writes onto the address node: the
                      // resolver in `content`, with `editable: false` and no children.
                      components: [
                        {
                          tagName: "p",
                          type: "text",
                          editable: false,
                          attributes: { "data-loc": "address" },
                          content: {
                            type: "data-variable",
                            path: "content.values.venueAddress",
                            defaultValue: "",
                          },
                        },
                      ],
                    },
                  ],
                },
              },
            ],
          },
        ],
      },
      { venueAddress: ADDRESS },
    );

    expect(html).toContain(ADDRESS);
    // The cover-block rule: never a literal token on a published page.
    expect(html).not.toContain("content.values");
    expect(html).not.toContain("{{");
  });

  it("backs every script-prop with a changeProp trait", () => {
    // A prop in `script-props` with no `changeProp: true` trait never reaches the
    // script — GrapesJS writes it to an HTML attribute — and the failure is silent.
    const editor = headless();
    const block = dropLocation(editor);

    const propNames = (block.get("script-props") ?? []) as string[];
    const traits = (block.get("traits") ?? []) as Array<{
      get: (key: string) => unknown;
    }>;
    const changeProps = traits
      .map((trait) => (trait.get("changeProp") ? trait.get("name") : null))
      .filter(Boolean);

    for (const name of propNames) expect(changeProps).toContain(name);
  });

  it("defaults an absent [data-env] to the editor, not to production", () => {
    const editor = headless();
    const block = dropLocation(editor);
    expect(String(block.get("script"))).toContain(
      'wrapper.getAttribute("data-env") || "production" : "editor"',
    );
  });
});
