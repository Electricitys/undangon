import type { ProjectData } from "@repo/editor/components/Editor/provider";

/**
 * Seeded documents for `/testing-editor`, chosen by `?fixture=`.
 *
 * This route is the only place the editor runs without a session, a record or a
 * database — which makes it the only place a UI change can be exercised in a few
 * seconds. What it could not do was exercise anything that needs *content* to
 * look at: the Content Fields panel with no fields declared is an empty state,
 * and the Layers panel over one `<section>` cannot show a block row, a locked
 * subtree or a drill. So verifying those meant temporarily editing this route,
 * checking, and editing it back — a cycle that is slow, easy to leave half
 * undone, and shows up as a diff on a public page.
 *
 * These fixtures are that cycle, written down once. Rules they follow:
 *
 * - **Query-string only, never the default.** `?fixture=` off, the route renders
 *   exactly what it always did, so nothing here can change how the page behaves
 *   for anyone who simply opens it.
 * - **Definitions, never HTML strings.** A `components` string is parsed with
 *   `DOMParser`; the same fixture has to be loadable by the headless renderer,
 *   where that does not exist (ADR 0007). The default document above predates
 *   that rule and is left alone; anything added here obeys it.
 * - **No network.** No presets loader, no asset manager, no block library — the
 *   panel set stays the public one plus whatever the fixture explicitly needs.
 */
export type FixtureName = "template";

export const isFixtureName = (value: unknown): value is FixtureName =>
  value === "template";

/** The reserved content source's id and record id — see `@repo/editor/content-fields`. */
const CONTENT = { source: "content", record: "values" };

/** What a designer's section looks like once a block plugin has built it. */
const LOCKED = { draggable: false, removable: false, copyable: false };

/**
 * A template mid-authoring: content fields declared across two sections, and a
 * page holding one block (locked internals) beside one ordinary heading.
 *
 * Between them those cover every branch the two panels have — grouped and
 * ungrouped fields, a block row and a plain row, a drillable subtree, and a
 * locked child whose context menu must refuse to restructure it.
 */
const templateFixture = (): ProjectData =>
  ({
    title: "Fixture · template",
    state: "draft",
    assets: [],
    pages: [
      {
        name: "Home page",
        component: {
          components: [
            {
              tagName: "section",
              // The property behind both the block lock and the Layers collapse.
              srgGroup: true,
              attributes: { class: "p-4" },
              components: [
                {
                  ...LOCKED,
                  type: "text",
                  tagName: "h1",
                  components: [{ type: "textnode", content: "Ayu & Budi" }],
                },
                {
                  ...LOCKED,
                  type: "text",
                  tagName: "p",
                  components: [
                    { type: "textnode", content: "14 November 2026" },
                  ],
                },
              ],
            },
            {
              // `type: "text"` because that is what every block plugin builds
              // and what a designer drops from the Blocks panel — it is the type
              // that opens the RTE on double-click, so a fixture without it
              // cannot exercise anything that has to behave around text editing.
              type: "text",
              tagName: "h2",
              components: [
                { type: "textnode", content: "An ordinary heading" },
              ],
            },
          ],
        },
      },
    ],
    dataSources: [
      {
        id: CONTENT.source,
        records: [{ id: CONTENT.record }],
        schema: {
          brideName: {
            type: "string",
            control: "text",
            label: "Bride",
            group: "Couple",
            order: 0,
          },
          groomName: {
            type: "string",
            control: "text",
            label: "Groom",
            group: "Couple",
            order: 1,
          },
          venue: {
            type: "string",
            control: "text",
            label: "Venue",
            group: "Venue",
            order: 2,
          },
          note: {
            type: "string",
            control: "textarea",
            label: "Note",
            order: 3,
          },
        },
      },
    ],
  }) as unknown as ProjectData;

export const fixtureData = (name: FixtureName): ProjectData => {
  switch (name) {
    case "template":
      return templateFixture();
  }
};
