import { describe, expect, it } from "vitest";
import grapesjs, { type Component, type Editor } from "grapesjs";
import { HEADLESS_RENDER_OPTIONS } from "../../components/Editor/constants/default-options";
import { renderProjectData } from "../../render/render-project-data";
import { COUNTDOWN_FIELD_NAME, PluginCountdownBlock } from "./index";
import { GjsPluginCountdownBlock } from "./grapesjs-plugin";

const headless = (): Editor =>
  grapesjs.init({
    headless: true,
    ...HEADLESS_RENDER_OPTIONS,
    plugins: [GjsPluginCountdownBlock],
  } as never);

const dropCountdown = (editor: Editor): Component => {
  const wrapper = editor.Pages.getSelected()!.getMainComponent();
  const [block] = wrapper.append({ type: "srg-comp-countdown-1" });
  return block!;
};

const EVENT_DATE = "2026-11-14T09:00";

/** A project as a designer who declared the conventional field would leave it. */
const projectWithField = (extra: Record<string, unknown> = {}) => ({
  dataSources: [
    {
      id: "content",
      records: [{ id: "values" }],
      schema: {
        [COUNTDOWN_FIELD_NAME]: {
          type: "date",
          control: "datetime",
          label: "Tanggal acara",
        },
      },
    },
  ],
  pages: [
    {
      frames: [
        {
          component: {
            type: "wrapper",
            components: [{ type: "srg-comp-countdown-1" }],
          },
        },
      ],
    },
  ],
  ...extra,
});

describe("srg-comp-countdown-1", () => {
  it("drops with four unit hooks and three state panels", () => {
    const editor = headless();
    dropCountdown(editor);
    const html = editor.getHtml();

    for (const unit of ["days", "hours", "minutes", "seconds"]) {
      expect(html).toContain(`data-countdown="${unit}"`);
      expect(html).toContain(`data-countdown-label="${unit}"`);
    }
    for (const state of ["counting", "finished", "unset"]) {
      expect(html).toContain(`data-countdown="${state}"`);
    }
  });

  it("seeds real digits rather than blanks", () => {
    // What a guest with JavaScript disabled sees, and what the designer measures
    // their layout against.
    const editor = headless();
    dropCountdown(editor);
    expect(editor.getHtml()).toMatch(/data-countdown="days"[^>]*>00</);
  });

  it("keeps the state hook on a child, never on the root", () => {
    /**
     * `ComponentView.updateAttributes` starts with `__clearAttributes()` and fires
     * whenever the bound `data-target-at` re-resolves, so anything the script writes
     * to the root is wiped — and `renderAttributes` never re-runs the script, so it
     * would never be rewritten.
     */
    const editor = headless();
    const block = dropCountdown(editor);

    expect(block.getAttributes()["data-countdown-state"]).toBeUndefined();
    expect(editor.getHtml()).toMatch(
      /data-countdown="states"[^>]*data-countdown-state="counting"/,
    );
  });

  /**
   * ⚠️ THE BINDING FENCE, per block.
   *
   * The block ships bound to a content field through a **custom attribute**, and
   * `attributes: { class: [...] }` on the same node would silently convert that
   * resolver to a literal on save. `render/attribute-resolver.test.ts` pins the
   * GrapesJS behaviour; these two assert that *this block* stays on the safe side of
   * it.
   */
  describe("the target-date binding", () => {
    it("carries its classes through the selector collection, not through attributes", () => {
      /**
       * Asserted on the **saved** shape, not on `getAttributes()` — that composes a
       * `class` string from the selector collection for output, so it is `class`-bearing
       * either way and cannot tell the two authoring routes apart.
       *
       * What matters is that the persisted node keeps its classes in `classes` and its
       * `attributes` free of a `class` key, because a `class` sitting in `attributes`
       * alongside the resolver is what `initClasses` trips over.
       */
      const editor = headless();
      const block = dropCountdown(editor);

      expect(block.getClasses()).toContain("srg-countdown");

      const saved = block.toJSON() as {
        classes?: unknown[];
        attributes?: Record<string, unknown>;
      };
      expect(saved.classes).toBeTruthy();
      expect(saved.attributes ?? {}).not.toHaveProperty("class");
    });

    it("round-trips as a resolver, not as a baked date", () => {
      const editor = grapesjs.init({
        headless: true,
        ...HEADLESS_RENDER_OPTIONS,
        plugins: [GjsPluginCountdownBlock],
        dataSources: [
          { id: "content", records: [{ id: "values", eventDate: EVENT_DATE }] },
        ],
        projectData: {
          dataSources: [
            { id: "content", records: [{ id: "values", eventDate: EVENT_DATE }] },
          ],
          pages: [
            {
              frames: [
                {
                  component: {
                    type: "wrapper",
                    components: [{ type: "srg-comp-countdown-1" }],
                  },
                },
              ],
            },
          ],
        },
      } as never);

      const saved = JSON.stringify(editor.getProjectData());
      expect(saved).toContain("data-variable");
      // The failure mode: the customer's field silently stops driving the block.
      expect(saved).not.toContain(`"data-target-at":"${EVENT_DATE}"`);
    });

    it("resolves the customer's answer into the published HTML", () => {
      const { html } = renderProjectData(projectWithField() as never, {
        plugins: [PluginCountdownBlock],
        env: "production",
        contentValues: { [COUNTDOWN_FIELD_NAME]: EVENT_DATE },
      });

      expect(html).toContain(`data-target-at="${EVENT_DATE}"`);
      expect(html).not.toContain("content.values");
      expect(html).not.toContain("{{");
    });

    it("resolves to empty, never a literal path, when the field is undeclared", () => {
      // The state a designer sees before declaring the field, and the state the block
      // has to fall cleanly into rather than printing a path on a wedding page.
      const { html } = renderProjectData(
        {
          pages: [
            {
              frames: [
                {
                  component: {
                    type: "wrapper",
                    components: [{ type: "srg-comp-countdown-1" }],
                  },
                },
              ],
            },
          ],
        } as never,
        { plugins: [PluginCountdownBlock], env: "production", contentValues: null },
      );

      expect(html).toContain('data-target-at=""');
      expect(html).not.toContain("content.values");
    });
  });

  describe("the serialized script", () => {
    const scriptSource = () => {
      const editor = headless();
      return String(dropCountdown(editor).get("script"));
    };

    it("stamps a naive date with the event's offset, not the viewer's", () => {
      // Without this, a date-only value is parsed as UTC (7h early for everyone) and a
      // datetime value is parsed in the reader's own zone (wrong for the diaspora).
      const source = scriptSource();
      expect(source).toContain('props.utcOffset || "+07:00"');
    });

    it("cleans up its interval by handle and by isConnected, not by a boolean", () => {
      /**
       * A `__srgBound` boolean would be wrong twice over: it would stop the script
       * re-running to pick up a changed offset, and it would not prevent the actual
       * leak, which is `ComponentView.reset()` handing the script a brand-new element
       * on every `script-props` change and orphaning the old element's timer.
       */
      const source = scriptSource();
      expect(source).toContain("clearInterval");
      expect(source).toContain("isConnected");
      expect(source).not.toContain("__srgCountdownBound");
    });

    it("defaults an absent [data-env] to the editor, not to production", () => {
      expect(scriptSource()).toContain(
        'wrapper.getAttribute("data-env") || "production" : "editor"',
      );
    });
  });

  it("backs every script-prop with a changeProp trait", () => {
    // A prop in `script-props` with no `changeProp: true` trait never reaches the
    // script — GrapesJS writes it to an HTML attribute — and the failure is silent.
    const editor = headless();
    const block = dropCountdown(editor);

    const propNames = (block.get("script-props") ?? []) as string[];
    const traits = (block.get("traits") ?? []) as Array<{
      get: (key: string) => unknown;
    }>;
    const changeProps = traits
      .map((trait) => (trait.get("changeProp") ? trait.get("name") : null))
      .filter(Boolean);

    for (const name of propNames) expect(changeProps).toContain(name);
  });

  it("offers the three Indonesian zones as the offset trait", () => {
    const editor = headless();
    const block = dropCountdown(editor);
    const traits = (block.get("traits") ?? []) as Array<{
      get: (key: string) => unknown;
    }>;
    const offset = traits.filter((trait) => trait.get("name") === "utcOffset")[0];

    expect(offset).toBeDefined();
    expect(offset?.get("options")).toHaveLength(3);
  });
});
