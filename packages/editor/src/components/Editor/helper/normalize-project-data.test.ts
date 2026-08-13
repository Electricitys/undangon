import { describe, expect, it } from "vitest";
import { normalizeProjectData } from "./normalize-project-data";

/**
 * The image migrations, table-tested.
 *
 * This runs on `props.data` before `grapesjs.init`, which is the only moment the
 * second repair is possible at all: `ComponentImage`'s constructor copies
 * `attributes.src` over the `src` prop, so once a `Component` exists the resolver
 * is already gone and nothing outside can put it back.
 */

const RESOLVER = {
  type: "data-variable",
  collectionId: "gallery",
  variableType: "currentItem",
  path: "photo",
};

const project = (component: unknown) => ({
  pages: [{ frames: [{ component: { type: "wrapper", components: [component] } }] }],
});

type Node = {
  type?: string;
  tagName?: string;
  traits?: unknown;
  src?: Record<string, string>;
  attributes: Record<string, unknown>;
  components: Node[];
};

const firstNode = (data: unknown): Node =>
  (data as { pages: [{ frames: [{ component: Node }] }] }).pages[0].frames[0]
    .component.components[0]!;

describe("normalizeProjectData — bound image migrations", () => {
  it("converts a legacy repeat image back to a real `type: image`", () => {
    // The shape the old workaround saved: a plain `img` with the resolver on the
    // attribute, which cost it the image type entirely.
    const node = firstNode(
      normalizeProjectData(
        project({
          tagName: "img",
          type: "default",
          traits: [{ type: "text", name: "src" }],
          attributes: { id: "i08la", src: RESOLVER },
        }) as never,
      ),
    );

    expect(node.type).toBe("image");
    expect(node.src).toMatchObject(RESOLVER);
    expect(node.attributes.src).toBeUndefined();
    // The id is styling-relevant and must survive.
    expect(node.attributes.id).toBe("i08la");
    expect(node.tagName).toBeUndefined();
    expect(node.traits).toBeUndefined();
  });

  it("drops the poisoned mirror attribute, rescuing the resolver", () => {
    // Saved by a browser session before the view was fixed: the resolver is still
    // there, but the stale attribute would be copied over it on load and destroy it.
    const node = firstNode(
      normalizeProjectData(
        project({
          type: "image",
          src: RESOLVER,
          attributes: { src: "/c.jpg" },
        }) as never,
      ),
    );

    expect(node.src).toMatchObject(RESOLVER);
    expect(node.attributes.src).toBeUndefined();
  });

  it("leaves an ordinary static image completely alone", () => {
    const node = firstNode(
      normalizeProjectData(
        project({ type: "image", attributes: { src: "/hero.jpg" } }) as never,
      ),
    );

    expect(node.type).toBe("image");
    expect(node.attributes.src).toBe("/hero.jpg");
    expect(node.src).toBeUndefined();
  });

  it("leaves an already-correct bound image alone", () => {
    const node = firstNode(
      normalizeProjectData(project({ type: "image", src: RESOLVER }) as never),
    );

    expect(node.src).toMatchObject(RESOLVER);
    expect(node.attributes).toBeUndefined();
  });

  it("reaches images nested deep inside a repeat", () => {
    const node = firstNode(
      normalizeProjectData(
        project({
          type: "data-collection",
          components: [
            {
              type: "data-collection-item",
              components: [
                {
                  tagName: "figure",
                  components: [
                    { tagName: "img", type: "default", attributes: { src: RESOLVER } },
                  ],
                },
              ],
            },
          ],
        }) as never,
      ),
    );

    const image = node.components[0]!.components[0]!.components[0]!;
    expect(image.type).toBe("image");
    expect(image.src).toMatchObject(RESOLVER);
  });

  it("does not mutate the caller's object", () => {
    // Callers pass data Next may have cached and the editor holds in a `useMemo`.
    const input = project({
      tagName: "img",
      type: "default",
      attributes: { src: RESOLVER },
    });
    const snapshot = JSON.stringify(input);

    normalizeProjectData(input as never);

    expect(JSON.stringify(input)).toBe(snapshot);
  });

  it("still fills the collections GrapesJS expects", () => {
    const data = normalizeProjectData({});

    expect(data.pages).toEqual([]);
    expect(data.styles).toEqual([]);
    expect(data.assets).toEqual([]);
    expect(data.fontFamilies).toEqual([]);
  });
});
