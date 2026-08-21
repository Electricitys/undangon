import { describe, expect, it } from "vitest";
import grapesjs from "grapesjs";
import { HEADLESS_RENDER_OPTIONS } from "../components/Editor/constants/default-options";
import { PluginValueFormat } from "../plugins/ValueFormat";
import { renderProjectData } from "./render-project-data";

/**
 * A bound date, formatted, through the **real** publish path.
 *
 * ## Why this file and not only the formatter's own suite
 *
 * `datetime/format-naive.test.ts` proves the string arithmetic. It cannot prove
 * any of what actually ships:
 *
 * 1. That the format **reaches a published page at all** — it lives on the `text`
 *    type, so it exists only if `PluginValueFormat` is in the render plugin list
 *    with `production` among its `environments`. Drop either and every invitation
 *    publishes `2026-11-14T09:00`, and nothing fails.
 * 2. That a binding **with no format is byte-identical** to before. This is a
 *    change to the type every text component uses; a regression here is a
 *    regression everywhere.
 * 3. That the format **does not leak into an attribute binding**. This is the one
 *    that would have broken shipped blocks — see the last block below.
 * 4. That the resolver **round-trips as a resolver**, keeping its format —
 *    `attribute-resolver.test.ts:88`'s guarantee, extended to a new key.
 */

const FORMAT = { kind: "date", pattern: "dddd, D MMMM YYYY", locale: "id" };

const boundText = (extra: Record<string, unknown> = {}) => ({
  tagName: "p",
  type: "text",
  // The invariant a bound text node holds: no children, not editable — or
  // `__innerHTML` stops returning `content`. See `content-fields.md` §Text.
  editable: false,
  content: {
    type: "data-variable",
    path: "content.values.eventDate",
    defaultValue: "",
    ...extra,
  },
});

const project = (components: unknown[]) => ({
  dataSources: [
    {
      id: "content",
      records: [{ id: "values" }],
      schema: {
        eventDate: { type: "date", control: "datetime", label: "Event date" },
      },
    },
  ],
  pages: [{ frames: [{ component: { type: "wrapper", components } }] }],
});

const render = (components: unknown[], eventDate = "2027-01-17T19:30") =>
  renderProjectData(project(components) as never, {
    plugins: [PluginValueFormat],
    env: "production",
    contentValues: { eventDate },
  }).html;

describe("a formatted bound date", () => {
  it("publishes the format the designer chose, not the stored string", () => {
    const html = render([boundText({ srgFormat: FORMAT })]);

    expect(html).toContain("Minggu, 17 Januari 2027");
    expect(html).not.toContain("2027-01-17T19:30");
  });

  it("gives one field three readings on one page, which is the whole point", () => {
    const html = render([
      boundText({ srgFormat: { kind: "date", pattern: "DD" } }),
      boundText({ srgFormat: FORMAT }),
      boundText({ srgFormat: { kind: "date", pattern: "DD.MM.YYYY" } }),
      boundText({ srgFormat: { kind: "date", pattern: "HH.mm" } }),
    ]);

    expect(html).toContain(">17<");
    expect(html).toContain("Minggu, 17 Januari 2027");
    expect(html).toContain("17.01.2027");
    expect(html).toContain("19.30");
  });

  it("takes the customer's answer, not the designer's sample", () => {
    const html = render([boundText({ srgFormat: FORMAT })], "2026-11-14");

    expect(html).toContain("Sabtu, 14 November 2026");
  });

  it("publishes nothing for a date the customer left blank", () => {
    const html = render([boundText({ srgFormat: FORMAT })], "");

    expect(html).not.toContain("Januari");
    expect(html).toContain("<p");
  });

  it("publishes junk raw, so it is visible rather than silently gone", () => {
    const html = render([boundText({ srgFormat: FORMAT })], "next April");

    expect(html).toContain("next April");
  });

  it("round-trips as a resolver, keeping the format", () => {
    /**
     * The format is a key GrapesJS **stores and never acts on**, so its survival
     * is our invariant to pin, not the library's. It rides through
     * `DataVariable.toJSON`, whose filter drops only keys equal to `defaults()` —
     * a set our key is deliberately not in. If a library bump ever tightened that
     * filter, every designer's format choice would vanish on the next save with
     * nothing to warn them, so this is a fence.
     *
     * Needs its own editor: `renderProjectData` returns markup, not a project.
     */
    const editor = grapesjs.init({
      headless: true,
      ...HEADLESS_RENDER_OPTIONS,
      plugins: [PluginValueFormat.plugin!],
      projectData: project([boundText({ srgFormat: FORMAT })]),
    } as never);

    const saved = JSON.stringify(editor.getProjectData());

    expect(saved).toContain("srgFormat");
    expect(saved).toContain("dddd, D MMMM YYYY");
    // Still a resolver, not the value it happened to resolve to.
    expect(saved).toContain("data-variable");
    expect(saved).not.toContain("Januari");
  });
});

describe("a binding with no format", () => {
  /**
   * This plugin extends the type every text component in the product uses, so
   * "changes nothing unless asked" is the load-bearing claim.
   */
  it("publishes exactly what it did before", () => {
    const html = render([boundText()]);

    expect(html).toContain("2027-01-17T19:30");
  });

  it("is byte-identical with the plugin and without it", () => {
    const components = [boundText(), { tagName: "h1", type: "text", content: "Ayu" }];
    const args = {
      env: "production" as const,
      contentValues: { eventDate: "2027-01-17T19:30" },
    };

    const withPlugin = renderProjectData(project(components) as never, {
      ...args,
      plugins: [PluginValueFormat],
    });
    const without = renderProjectData(project(components) as never, {
      ...args,
      plugins: [],
    });

    expect(withPlugin.html).toBe(without.html);
  });

  it("leaves a text component with children alone", () => {
    // `__innerHTML` concatenates child markup there, and a concatenation of
    // markup is not a date. Formatting it would be nonsense at best.
    const html = render([
      {
        tagName: "div",
        type: "text",
        srgFormat: FORMAT,
        components: [{ tagName: "span", components: [{ type: "textnode", content: "Ayu" }] }],
      },
    ]);

    expect(html).toContain("<span");
    expect(html).toContain("Ayu");
  });
});

describe("an attribute binding", () => {
  /**
   * ⚠️ **The regression that mattered most, and the reason this is a component
   * type rather than a resolver patch.**
   *
   * `plugins/Countdown` binds the same `eventDate` into `data-target-at`, and its
   * serialized script parses that with `naiveToEpoch`. `plugins/Agenda` does the
   * same with `data-agenda-at`. A format applied at
   * `DataVariable.getDataValue` — the tempting single chokepoint — would hand both
   * scripts `Sabtu, 17 Januari 2027`, `naiveToEpoch` would return `NaN`, and both
   * blocks would show their "unset" state on every published invitation.
   *
   * So: an attribute carrying a date stays **raw**, even on a page where a text
   * binding to the same field is formatted.
   */
  it("stays raw, even next to a formatted text binding on the same field", () => {
    const html = render([
      boundText({ srgFormat: FORMAT }),
      {
        tagName: "div",
        // `classes`, never `attributes.class` — that lift destroys an attribute
        // resolver (`attribute-resolver.test.ts:156`).
        classes: ["srg-countdown"],
        attributes: {
          "data-target-at": {
            type: "data-variable",
            path: "content.values.eventDate",
            defaultValue: "",
          },
        },
      },
    ]);

    // The script's input is untouched…
    expect(html).toContain('data-target-at="2027-01-17T19:30"');
    // …while the reader's copy is formatted.
    expect(html).toContain("Minggu, 17 Januari 2027");
  });

  it("ignores a format even if one is written onto it", () => {
    // Belt and braces: the picker only offers a format for the `content` trait, so
    // this shape should not occur — but an imported project or a hand-edited
    // document could carry it, and a block's parser must not be at its mercy.
    const html = render([
      {
        tagName: "div",
        classes: ["srg-countdown"],
        attributes: {
          "data-target-at": {
            type: "data-variable",
            path: "content.values.eventDate",
            defaultValue: "",
            srgFormat: FORMAT,
          },
        },
      },
    ]);

    expect(html).toContain('data-target-at="2027-01-17T19:30"');
    expect(html).not.toContain("Januari");
  });
});
