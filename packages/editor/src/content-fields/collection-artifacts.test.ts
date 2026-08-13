import { describe, expect, it } from "vitest";
import { withoutCollectionArtifacts } from "./collection-artifacts";

/**
 * A project holding one repeat: a `data-collection` whose single
 * `data-collection-item` template carries the id `tpl`.
 */
const project = (styles: Record<string, unknown>[]) => ({
  pages: [
    {
      frames: [
        {
          component: {
            type: "wrapper",
            components: [
              {
                type: "data-collection",
                dataResolver: { collectionId: "gallery" },
                components: [
                  {
                    type: "data-collection-item",
                    attributes: { id: "tpl" },
                    classes: ["srg-repeat-item"],
                    components: [
                      { type: "text", attributes: { id: "cap" } },
                    ],
                  },
                ],
              },
            ],
          },
        },
      ],
    },
  ],
  styles,
});

const selectors = (pd: { styles?: unknown }) =>
  (pd.styles as Record<string, unknown>[]).map(
    (rule) => rule.selectorsAdd ?? (rule.selectors as string[])?.[0],
  );

describe("withoutCollectionArtifacts", () => {
  it("drops the clone rules a repeat mints on every save", () => {
    // `Component.clone()` copies each `#id` rule under a fresh id. Those ids do
    // not exist on the next load, so the rules pile up unmatched — measured
    // going 1 → 5 → 9 → 13 → 17 across five save cycles.
    const cleaned = withoutCollectionArtifacts(
      project([
        { selectors: ["#cap"], style: { color: "red" } },
        { selectors: ["#cap-2"], style: { color: "red" } },
        { selectors: ["#cap-3"], style: { color: "red" } },
      ]),
    );

    expect(selectors(cleaned)).toEqual(["#cap"]);
  });

  it("drops the `display:none` a zero-row save bakes into the template item", () => {
    // The rule that makes a customer's *first* photo invisible: with exactly one
    // row `rebuildChildrenFromCollection` early-returns, so nothing clears it.
    const cleaned = withoutCollectionArtifacts(
      project([{ selectors: ["#tpl"], style: { display: "none" } }]),
    );

    expect(cleaned.styles).toEqual([]);
  });

  it("keeps a `display:none` the designer meant", () => {
    // Same declaration, but on an ordinary node rather than a repeat template.
    const cleaned = withoutCollectionArtifacts(
      project([{ selectors: ["#cap"], style: { display: "none" } }]),
    );

    expect(selectors(cleaned)).toEqual(["#cap"]);
  });

  it("keeps a hidden template that is also styled — that is authored, not an artifact", () => {
    const cleaned = withoutCollectionArtifacts(
      project([
        { selectors: ["#tpl"], style: { display: "none", padding: "8px" } },
      ]),
    );

    expect(selectors(cleaned)).toEqual(["#tpl"]);
  });

  it("leaves class rules alone — the shape a repeat item must be styled with", () => {
    const styles = [
      { selectors: ["srg-repeat-item"], style: { padding: "24px" } },
      { selectorsAdd: ".srg-repeat", style: { display: "grid" } },
    ];
    const pd = project(styles);

    expect(withoutCollectionArtifacts(pd)).toBe(pd);
  });

  it("reads ids out of `selectorsAdd`, the shape a sold block carries", () => {
    const cleaned = withoutCollectionArtifacts(
      project([
        { selectors: [], selectorsAdd: "#cap", style: { color: "red" } },
        { selectors: [], selectorsAdd: "#gone .x", style: { color: "blue" } },
      ]),
    );

    expect(selectors(cleaned)).toEqual(["#cap"]);
  });

  it("returns the very same object when nothing needs dropping", () => {
    // Non-mutating is not enough: callers hold this in a `useMemo` and Next may
    // have cached it, so an unnecessary new object is a needless re-render.
    const pd = project([{ selectors: ["#cap"], style: { color: "red" } }]);
    expect(withoutCollectionArtifacts(pd)).toBe(pd);
  });

  it("does not mutate its input", () => {
    const pd = project([
      { selectors: ["#cap"], style: { color: "red" } },
      { selectors: ["#cap-2"], style: { color: "red" } },
    ]);
    withoutCollectionArtifacts(pd);
    expect(pd.styles).toHaveLength(2);
  });

  it("refuses to guess when the project carries no ids at all", () => {
    // Every id rule would look orphaned, and deleting the lot on a document we
    // failed to parse is far worse than leaving dead weight.
    const pd = { pages: [], styles: [{ selectors: ["#cap"], style: {} }] };
    expect(withoutCollectionArtifacts(pd)).toBe(pd);
  });

  it("tolerates documents that are not projects", () => {
    expect(withoutCollectionArtifacts(null)).toBeNull();
    expect(withoutCollectionArtifacts({})).toEqual({});
    expect(withoutCollectionArtifacts({ styles: [] })).toEqual({ styles: [] });
  });
});
