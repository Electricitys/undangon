import { describe, expect, it } from "vitest";
import { validateProject } from "./validate-project";
import { isRenderableComponentType } from "./component-types";

/**
 * The generator gauntlet's view of a repeatable field.
 *
 * Every check here guards a failure that is *silent* at render time:
 * `readContentFields` skips a malformed column rather than throwing, because it
 * runs on the public path. So a repeater with no usable columns publishes an
 * empty row instead of erroring, and only this gate can say so while there is
 * still someone to tell.
 */

const project = (schema: Record<string, unknown>, components: unknown[] = []) => ({
  pages: [
    {
      frames: [{ component: { type: "wrapper", components } }],
    },
  ],
  dataSources: [{ id: "content", records: [{ id: "values" }], schema }],
  styles: [],
});

const gallery = (over: Record<string, unknown> = {}) => ({
  type: "json",
  control: "repeater",
  label: "Gallery",
  fields: [{ name: "caption", type: "string", control: "text", label: "Caption" }],
  ...over,
});

const contentProblems = (pd: unknown) =>
  validateProject(pd)
    .filter((problem) => problem.gate === "content-field")
    .map((problem) => problem.message);

describe("the repeater's component types are renderable", () => {
  it("accepts the data-* family, which GrapesJS registers itself", () => {
    // Without this a repeater node is reported as degrading to a bare div, and
    // the generator's repair pass would helpfully delete the feature.
    expect(isRenderableComponentType("data-collection")).toBe(true);
    expect(isRenderableComponentType("data-collection-item")).toBe(true);
    expect(isRenderableComponentType("data-variable")).toBe(true);
  });
});

describe("validateProject — repeatable fields", () => {
  it("passes a well-formed repeater placed on a page", () => {
    expect(
      contentProblems(
        project({ gallery: gallery() }, [
          {
            type: "data-collection",
            dataResolver: {
              collectionId: "gallery",
              dataSource: { type: "data-variable", path: "content.values.gallery" },
            },
            components: [{ type: "data-collection-item", components: [] }],
          },
        ]),
      ),
    ).toEqual([]);
  });

  it("flags a repeater that declares no columns", () => {
    expect(contentProblems(project({ gallery: gallery({ fields: [] }) }))).toEqual([
      expect.stringMatching(/declares no `fields`/),
    ]);
    expect(contentProblems(project({ gallery: gallery({ fields: undefined }) })))
      .toEqual([expect.stringMatching(/declares no `fields`/)]);
  });

  it("flags a column name that cannot be resolved as a path", () => {
    expect(
      contentProblems(
        project({
          gallery: gallery({
            fields: [{ name: "a.b", type: "string", control: "text", label: "X" }],
          }),
        }),
      ),
    ).toEqual([expect.stringMatching(/unusable name `a\.b`/)]);
  });

  it("flags a duplicate column name", () => {
    expect(
      contentProblems(
        project({
          gallery: gallery({
            fields: [
              { name: "c", type: "string", control: "text", label: "One" },
              { name: "c", type: "string", control: "text", label: "Two" },
            ],
          }),
        }),
      ),
    ).toEqual([expect.stringMatching(/duplicate column name `c`/)]);
  });

  it("flags a nested repeater", () => {
    expect(
      contentProblems(
        project({
          gallery: gallery({
            fields: [{ name: "inner", type: "json", control: "repeater", label: "In" }],
          }),
        }),
      ),
    ).toEqual([expect.stringMatching(/nest one level only/)]);
  });

  it("flags a column whose stored type contradicts its control", () => {
    expect(
      contentProblems(
        project({
          gallery: gallery({
            fields: [{ name: "n", type: "string", control: "number", label: "N" }],
          }),
        }),
      ),
    ).toEqual([expect.stringMatching(/control `number` stores `number`/)]);
  });

  it("flags a default that is not a list of rows", () => {
    expect(
      contentProblems(project({ gallery: gallery({ default: "one, two" }) })),
    ).toEqual([expect.stringMatching(/`default` must be an array of rows/)]);
  });

  it("still enforces the field-level control/type pairing", () => {
    expect(
      contentProblems(project({ gallery: gallery({ type: "string" }) })),
    ).toEqual([expect.stringMatching(/control `repeater` stores `json`/)]);
  });
});
