import { describe, expect, it } from "vitest";
import grapesjs, { type Component, type Editor } from "grapesjs";
import { HEADLESS_RENDER_OPTIONS } from "../../components/Editor/constants/default-options";
import { renderProjectData } from "../../render/render-project-data";
import { InvalidFragmentError, serializeBlock } from "../../blocks";
import { readContentFields } from "../../content-fields";
import { GjsPluginAgendaBlock } from "./grapesjs-plugin";
import {
  AGENDA_FIELD,
  AGENDA_FIELD_NAME,
  ensureAgendaField,
  PluginAgendaBlock,
} from "./index";
import { googleCalendarUrl } from "./calendar-url";

const AGENDA_SCHEMA = {
  type: "json",
  control: "repeater",
  label: "Rangkaian acara",
  itemLabel: "Acara",
  fields: AGENDA_FIELD.fields,
};

const ROWS = [
  {
    title: "Akad Nikah",
    startAt: "2026-11-14T09:00",
    endAt: "2026-11-14T10:30",
    place: "Masjid Agung",
    note: "",
  },
  {
    title: "Resepsi",
    startAt: "2026-11-14T11:00",
    endAt: "",
    place: "Gedung Serbaguna",
    note: "Sesi foto 13:00",
  },
  {
    title: "Unduh Mantu",
    startAt: "2026-11-15T18:30",
    endAt: "2026-11-15T21:00",
    place: "Rumah Mempelai",
    note: "",
  },
];

const project = () => ({
  dataSources: [
    {
      id: "content",
      records: [{ id: "values" }],
      schema: { [AGENDA_FIELD_NAME]: AGENDA_SCHEMA },
    },
  ],
  pages: [
    {
      frames: [
        {
          component: {
            type: "wrapper",
            components: [{ type: "srg-comp-agenda-1" }],
          },
        },
      ],
    },
  ],
});

const render = (contentValues: Record<string, unknown> | null) =>
  renderProjectData(project() as never, {
    plugins: [PluginAgendaBlock],
    env: "production",
    contentValues,
  });

const headless = (projectData?: Record<string, unknown>): Editor =>
  grapesjs.init({
    headless: true,
    ...HEADLESS_RENDER_OPTIONS,
    plugins: [GjsPluginAgendaBlock],
    ...(projectData ? { projectData } : {}),
  } as never);

const dropAgenda = (editor: Editor): Component => {
  const wrapper = editor.Pages.getSelected()!.getMainComponent();
  const [block] = wrapper.append({ type: "srg-comp-agenda-1" });
  return block!;
};

/**
 * The per-row values the script reads, as they appear in the rendered HTML.
 *
 * The `href` itself is **not** assertable here: the serialized script runs in the
 * browser, not during a headless render, so rendered output carries the resolved
 * attributes and the script text but never a computed link. That split is deliberate —
 * the resolvers are what this layer proves, `calendar-url.ts` is unit-tested on its own,
 * and the wiring between them is what the e2e spec is for.
 */
const rowDates = (html: string) =>
  Array.from(html.matchAll(/data-agenda-at="([^"]*)"/g)).map((match) => match[1]!);

describe("srg-comp-agenda-1", () => {
  it("renders one row per answer, with each row's own values", () => {
    const { html } = render({ [AGENDA_FIELD_NAME]: ROWS });

    for (const entry of ROWS) {
      expect(html).toContain(entry.title);
      expect(html).toContain(entry.place);
    }
    // Asserted as a set of distinct values, not a count: an earlier repeater test
    // counted matches and would have passed with the same row three times.
    expect(new Set(rowDates(html))).toEqual(
      new Set(ROWS.map((entry) => entry.startAt)),
    );
  });

  it("leaves no literal binding token on a published page", () => {
    const { html } = render({ [AGENDA_FIELD_NAME]: ROWS });
    expect(html).not.toContain("content.values");
    expect(html).not.toContain("currentItem");
    expect(html).not.toContain("{{");
  });

  it("renders nothing visible for a schedule the customer cleared", () => {
    /**
     * And the mechanism is worth asserting rather than trusting: GrapesJS mints
     * `#<itemId>{display:none}` for an empty collection, which is *why* the template
     * row does not show through. It is also why the field must never default to zero
     * rows — that rule then bakes into a saved stylesheet.
     */
    const { html, css } = render({ [AGENDA_FIELD_NAME]: [] });

    expect(html).not.toContain("Akad Nikah");
    expect(css).toContain("display:none");
  });

  describe("Add to calendar (the URL, as a pure function)", () => {
    const url = (event: Parameters<typeof googleCalendarUrl>[0]) =>
      googleCalendarUrl({ utcOffset: "+07:00", ...event });

    it("stamps the event's own offset, not the viewer's", () => {
      // 09:00 WIB is 02:00 UTC. Parsed in the viewer's zone instead, a relative abroad
      // would get a calendar entry hours out.
      expect(url({ title: "Akad", startAt: "2026-11-14T09:00" })).toContain(
        "dates=20261114T020000Z",
      );
    });

    it("uses the row's end time when there is one", () => {
      // 10:30 WIB → 03:30 UTC.
      expect(
        url({
          title: "Akad",
          startAt: "2026-11-14T09:00",
          endAt: "2026-11-14T10:30",
        }),
      ).toContain("/20261114T033000Z");
    });

    it.each([
      ["absent", undefined],
      ["empty", ""],
      ["unparseable", "besok"],
      ["before the start", "2026-11-14T08:00"],
    ])("falls back to the default duration when the end is %s", (_label, endAt) => {
      // 11:00 WIB is 04:00 UTC, plus 120 minutes → 06:00 UTC. A backwards end time has
      // to take this path too, or the entry would be zero-length or negative.
      expect(url({ title: "Resepsi", startAt: "2026-11-14T11:00", endAt })).toContain(
        "dates=20261114T040000Z/20261114T060000Z",
      );
    });

    it("honours a custom duration", () => {
      expect(
        url({ title: "Akad", startAt: "2026-11-14T09:00", durationMinutes: 30 }),
      ).toContain("dates=20261114T020000Z/20261114T023000Z");
    });

    it("encodes the title and the place", () => {
      const href = url({
        title: "Akad & Resepsi",
        startAt: "2026-11-14T09:00",
        place: "Jl. A #1",
      });
      expect(href).toContain("text=Akad%20%26%20Resepsi");
      expect(href).toContain("location=Jl.%20A%20%231");
    });

    it("returns empty for a row with no usable date", () => {
      // The caller hides the link. A calendar entry at the epoch is worse than no
      // button at all.
      expect(url({ title: "Belum dijadwalkan", startAt: "" })).toBe("");
      expect(url({ title: "Belum dijadwalkan", startAt: "besok pagi" })).toBe("");
    });
  });

  describe("what the calendar link needs, resolved per row", () => {
    it("carries every field the script reads, as that row's own value", () => {
      const { html } = render({ [AGENDA_FIELD_NAME]: ROWS });

      for (const entry of ROWS) {
        expect(html).toContain(`data-agenda-at="${entry.startAt}"`);
        expect(html).toContain(`data-agenda-title="${entry.title}"`);
        expect(html).toContain(`data-agenda-place="${entry.place}"`);
      }
    });

    it("ships the anchor with no href, because it is computed", () => {
      const { html } = render({ [AGENDA_FIELD_NAME]: ROWS });
      expect(html).not.toMatch(/data-agenda="calendar"[^>]*href=/);
    });

    it("resolves a missing end time to empty rather than a literal path", () => {
      // Row 2 has no `endAt`, which the script must see as empty so it falls through to
      // the default duration.
      const { html } = render({ [AGENDA_FIELD_NAME]: [ROWS[1]] });
      expect(html).toContain('data-agenda-until=""');
    });
  });

  it("keeps its script on the block root, never inside the repeat", () => {
    /**
     * `withUniqueIds` renames duplicate ids in the rendered string but deliberately
     * skips `<script>` bodies, while GrapesJS emits `querySelectorAll('#<id>')`. A
     * script on a node inside the repeat would therefore bind to row 1 only — silently,
     * because every row would still *look* right.
     */
    const editor = headless();
    const block = dropAgenda(editor);

    const withScript: string[] = [];
    const walk = (node: Component) => {
      if (node.get("script")) withScript.push(String(node.get("name") ?? "?"));
      node.components().forEach(walk);
    };
    block.components().forEach(walk);

    expect(withScript).toEqual([]);
    expect(block.get("script")).toBeTruthy();
  });

  it("styles its row by class, never by id", () => {
    // Measured: an id-keyed rule is cloned per row and accumulates every save; a
    // `selectorsAdd` rule is wiped when the second row renders; a class rule is stable.
    const editor = headless();
    const block = dropAgenda(editor);

    // Read off the rendered markup rather than through `find`, which does not resolve
    // a selector into a collection's template item.
    expect(editor.getHtml()).toContain("srg-agenda-item");
    // And no id-keyed rule was authored for it.
    expect(editor.getCss()).not.toMatch(/#\w+\s*\{[^}]*flex-direction/);
  });

  /**
   * ⛔ The marketplace boundary, made executable.
   *
   * Pinned in both directions so nobody "fixes" the refusal: it is deliberate, and the
   * message is the designer-facing half of the decision.
   */
  it("refuses to be saved as a marketplace block", () => {
    const editor = headless();
    const block = dropAgenda(editor);

    expect(() => serializeBlock(editor, block)).toThrow(InvalidFragmentError);
    expect(() => serializeBlock(editor, block)).toThrow(/repeatable list/i);
  });

  describe("ensureAgendaField", () => {
    const withContentSource = () =>
      headless({
        dataSources: [{ id: "content", records: [{ id: "values" }], schema: {} }],
        pages: [{ frames: [{ component: { type: "wrapper" } }] }],
      });

    it("declares the field the block binds to", () => {
      const editor = withContentSource();
      ensureAgendaField(editor);

      const [field] = readContentFields(editor.getProjectData());
      expect(field?.name).toBe(AGENDA_FIELD_NAME);
      expect(field?.control).toBe("repeater");
      expect(field?.fields?.map((column) => column.name)).toEqual([
        "title",
        "startAt",
        "endAt",
        "place",
        "note",
      ]);
    });

    it("seeds two rows — never zero, and never one", () => {
      /**
       * Zero bakes `#<id>{display:none}` into the saved stylesheet. One hits
       * `rebuildChildrenFromCollection`'s early return, the bug that publishes a
       * customer's first row invisible.
       */
      const editor = withContentSource();
      ensureAgendaField(editor);

      const record = editor.DataSources.get("content")!.getRecord("values")!;
      expect(record.get(AGENDA_FIELD_NAME)).toHaveLength(2);
    });

    it("is idempotent", () => {
      const editor = withContentSource();
      ensureAgendaField(editor);
      ensureAgendaField(editor);

      expect(readContentFields(editor.getProjectData())).toHaveLength(1);
    });

    it("never overwrites a field the designer already relabelled", () => {
      // Somebody who renamed the columns, or a customer who filled in their real
      // schedule, keeps what they have. This only fills a gap.
      const editor = headless({
        dataSources: [
          {
            id: "content",
            records: [{ id: "values" }],
            schema: {
              [AGENDA_FIELD_NAME]: {
                ...AGENDA_SCHEMA,
                label: "Susunan Acara",
              },
            },
          },
        ],
        pages: [{ frames: [{ component: { type: "wrapper" } }] }],
      });

      ensureAgendaField(editor);

      const [field] = readContentFields(editor.getProjectData());
      expect(field?.label).toBe("Susunan Acara");
    });

    it("does nothing when there is no content source at all", () => {
      const editor = headless();
      expect(() => ensureAgendaField(editor)).not.toThrow();
    });
  });

  it("backs every script-prop with a changeProp trait", () => {
    const editor = headless();
    const block = dropAgenda(editor);

    const propNames = (block.get("script-props") ?? []) as string[];
    const traits = (block.get("traits") ?? []) as Array<{
      get: (key: string) => unknown;
    }>;
    const changeProps = traits
      .map((trait) => (trait.get("changeProp") ? trait.get("name") : null))
      .filter(Boolean);

    for (const name of propNames) expect(changeProps).toContain(name);
  });
});
