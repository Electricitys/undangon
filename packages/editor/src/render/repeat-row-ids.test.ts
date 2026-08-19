import { describe, expect, it } from "vitest";
import { renderProjectData } from "./render-project-data";
import { withUniqueIds } from "./repeat-row-ids";
import { readContentFields } from "../content-fields";
import { repeatCollectionDefinition } from "../plugins/ContentFields/repeat-blocks";

/**
 * A repeat stores one item and renders N clones of it, so every row used to
 * publish the template's ids verbatim — three elements answering to `#iimh`.
 * These pin both halves of the repair: the ids come out unique, and the styles
 * written against them still reach every row.
 */

const BANK_SCHEMA = {
  type: "json",
  control: "repeater",
  label: "Bank",
  itemLabel: "Bank",
  fields: [
    { name: "number", type: "string", control: "text", label: "Number" },
    { name: "logo", type: "string", control: "image", label: "Logo" },
  ],
};

const rows = [
  { number: "23456", logo: "/a.webp" },
  { number: "1234", logo: "/b.webp" },
  { number: "999", logo: "/c.webp" },
];

/**
 * The item's id is pinned rather than left to GrapesJS.
 *
 * Minted ids come from a counter shared across editor instances in a process,
 * so two renders of the same fixture do not agree on them — which is fine for a
 * real document (one document, one set of ids) but makes "style this id, then
 * check the rows" untestable without a fixed handle.
 */
const ITEM_ID = "bank-item";

const template = (extra: Record<string, unknown> = {}) => {
  const [field] = readContentFields({
    dataSources: [{ id: "content", records: [], schema: { bank: BANK_SCHEMA } }],
  });
  const collection = repeatCollectionDefinition(field!) as {
    components: { attributes?: Record<string, unknown> }[];
  };
  collection.components[0]!.attributes = {
    ...collection.components[0]!.attributes,
    id: ITEM_ID,
  };

  return {
    dataSources: [
      { id: "content", schema: { bank: BANK_SCHEMA }, records: [{ id: "values" }] },
    ],
    pages: [
      {
        frames: [
          {
            component: {
              type: "wrapper",
              components: [collection],
            },
          },
        ],
      },
    ],
    ...extra,
  };
};

const render = (
  projectData: Record<string, unknown>,
  contentValues: Record<string, unknown> | null,
) =>
  renderProjectData(projectData as never, {
    plugins: [],
    env: "production",
    contentValues,
  });

/** Every `id="…"` in document order. */
const ids = (html: string) =>
  [...html.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]!);

describe("repeat rows publish unique ids", () => {
  it("gives no two elements the same id", () => {
    const found = ids(render(template(), { bank: rows }).html);

    expect(found.length).toBeGreaterThan(3);
    expect(new Set(found).size).toBe(found.length);
  });

  it("leaves the first row's ids untouched, suffixing only the clones", () => {
    // The first row is the one a designer has seen, styled and may have linked
    // to, so it keeps the id it always had.
    const found = ids(render(template(), { bank: rows }).html);
    const originals = found.filter((id) => !/-r\d+$/.test(id));

    // Three elements per row — the item, its number and its logo.
    expect(originals).toHaveLength(3);
    for (const id of originals) {
      expect(found).toContain(`${id}-r2`);
      expect(found).toContain(`${id}-r3`);
    }
  });

  it("still renders each row's own data", () => {
    // The ids change; nothing else about the row may.
    const { html } = render(template(), { bank: rows });

    expect(html.match(/src="[^"]*"/g)).toEqual([
      'src="/a.webp"',
      'src="/b.webp"',
      'src="/c.webp"',
    ]);
    expect(html).toContain("23456");
    expect(html).toContain("1234");
    expect(html).toContain("999");
  });

  it("carries an id-keyed style across every row", () => {
    // `componentFirst: true` makes `#id` what the Style Manager writes, so this
    // is the normal shape of a designer styling anything inside a repeat.
    // Renaming without mirroring would leave rows 2..N unstyled.
    const { css, html } = render(
      template({ styles: [{ selectors: [`#${ITEM_ID}`], style: { padding: "24px" } }] }),
      { bank: rows },
    );

    // Assert against the ids that are actually in the document, one row at a
    // time. Counting `padding:24px` would not do it: GrapesJS mints its own
    // `#id-2`, `#id-3` rules when it clones a styled subtree, and those match no
    // element — they are the orphans `withoutCollectionArtifacts` sweeps.
    const rendered = ids(html).filter((id) => id.startsWith(ITEM_ID));
    expect(rendered).toEqual([ITEM_ID, `${ITEM_ID}-r2`, `${ITEM_ID}-r3`]);

    for (const id of rendered) {
      expect(css).toMatch(new RegExp(`#${id}\\s*\\{[^}]*padding:24px`));
    }
  });

  it("mirrors a rule inside a media query as a media rule", () => {
    const { css } = render(
      template({
        styles: [
          {
            selectors: [`#${ITEM_ID}`],
            style: { padding: "8px" },
            // Mobile-first, matching the tablet breakpoint in
            // `constants/default-options.ts`. Deliberately *not*
            // `(max-width: 599px)`: `normalizeLegacyMedia` promotes that one to
            // base on the way in, so it would never reach `@media` at all.
            mediaText: "(min-width: 768px)",
            atRuleType: "media",
          },
        ],
      }),
      { bank: rows },
    );

    const media = css.slice(css.indexOf("@media"));
    expect(media).toContain(`#${ITEM_ID}-r2`);
    expect(media).toContain(`#${ITEM_ID}-r3`);
  });

  it("leaves a project with no repeat alone", () => {
    const plain = {
      pages: [
        {
          frames: [
            {
              component: {
                type: "wrapper",
                components: [{ tagName: "section", attributes: { id: "hero" } }],
              },
            },
          ],
        },
      ],
      styles: [{ selectors: ["#hero"], style: { padding: "8px" } }],
    };

    const { html, css } = render(plain, null);
    expect(ids(html)).toEqual(["hero"]);
    expect(css.match(/#hero/g)).toHaveLength(1);
  });
});

describe("withUniqueIds", () => {
  it("returns the input untouched when nothing collides", () => {
    const html = `<div id="a"><span id="b">hi</span></div>`;
    const result = withUniqueIds(html);

    expect(result.html).toBe(html);
    expect(result.renamed.size).toBe(0);
  });

  it("does not touch an `id=` that is inside a script or style body", () => {
    // The only places in an export where `<` and `>` are not markup, and the
    // only places a literal `id="…"` can appear without being an attribute.
    const html =
      `<div id="row"></div>` +
      `<script>var s = ' id="row" ';</script>` +
      `<style>/* id="row" */</style>` +
      `<div id="row"></div>`;

    const { html: out, renamed } = withUniqueIds(html);

    expect(out).toContain(`<script>var s = ' id="row" ';</script>`);
    expect(out).toContain(`<style>/* id="row" */</style>`);
    expect(renamed.get("row")).toEqual(["row-r2"]);
  });

  it("leaves `data-id` alone", () => {
    const html = `<div data-id="x"></div><div data-id="x"></div>`;
    expect(withUniqueIds(html).html).toBe(html);
  });
});
