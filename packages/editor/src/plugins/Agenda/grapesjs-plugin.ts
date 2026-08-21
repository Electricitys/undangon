import type { Plugin } from "grapesjs";
import {
  BLOCK_CATEGORY_SECTIONS,
  lockDefinitions,
  SRG_GROUP_PROP,
} from "../../blocks";
import { contentFieldPath } from "../../content-fields";
import { UTC_OFFSET_TRAIT } from "../../datetime/naive-datetime";
import {
  FORMAT_RESOLVER_KEY,
  type ValueFormatSpec,
} from "../../datetime/format-naive";
import {
  AGENDA_FIELD_NAME,
  ensureAgendaField,
} from "./agenda-field";

/**
 * *Rangkaian Acara* — the event schedule, with *Add to calendar* per row.
 *
 * ## Why a repeater rather than authored rows
 *
 * An agenda is **data the customer owns**. The couple must be able to change their own
 * akad time from their content form, without opening the editor. That is the whole
 * reason content fields exist, and `docs/features/content-fields.md` already draws this
 * line: N-of-a-record goes through the repeater, N-of-a-component is what the gift
 * block's rekening cards are.
 *
 * ## ⛔ The price, stated plainly: this block can never be sold
 *
 * `serializeBlock` → `assertNoCollections` refuses any fragment containing a
 * `data-collection`, for two measured reasons in its own docblock: a fragment's rules
 * are emitted `selectorsAdd`-shaped and GrapesJS wipes those off a collection's template
 * item as soon as a second row renders, and a `BlockFragment` carries no content-field
 * definitions, so the buyer's project would have nothing to repeat over.
 *
 * Consequences, all permanent:
 *
 * - "Save as block" on an agenda section fails **by design**, with a message telling the
 *   designer to move the repeat out.
 * - The agenda is therefore available only as this built-in. Every visual variation has
 *   to be reachable by *restyling* it — which is why the `data-agenda` hooks and
 *   `srg-agenda-*` classes are deliberately thorough: a designer must never need to
 *   restructure the tree to get the look they want.
 * - Blocks the marketplace sells for the `agenda` role stay presentational: pretty
 *   static schedules with no customer data behind them.
 *
 * The alternative — designer-authored `srg-comp-agenda-item-1` rows, the gift-block
 * shape — *is* sellable and was rejected: it costs the customer form, which is the more
 * important half.
 *
 * ## ⚠️ The script lives on the block root, and must stay there
 *
 * `render/repeat-row-ids.ts` renames duplicate ids in the rendered *string* but
 * deliberately skips `<script>` bodies, while GrapesJS's script generator emits
 * `querySelectorAll('#<id>')`. A script attached to a node *inside* the repeat would
 * therefore bind to row 1 only, silently. One script on the root, `querySelectorAll`
 * from there.
 */

const text = (
  tagName: string,
  content: string,
  classes: string[],
  name?: string,
) => ({
  tagName,
  type: "text",
  ...(name ? { name } : {}),
  classes,
  components: [{ type: "textnode", content }],
});

/**
 * A resolver scoped to the row being rendered. `path` is a **column** name, not a
 * data-source path — that is what `variableType: "currentItem"` means.
 *
 * `format` rides on the resolver, which is where a per-binding format lives
 * ([ADR 0034]) — so the designer can change it from the Trait Manager afterwards,
 * exactly as if they had chosen it themselves. That is the point of putting it
 * here rather than hardcoding a formatted string.
 */
const row = (path: string, format?: ValueFormatSpec) => ({
  type: "data-variable",
  collectionId: AGENDA_FIELD_NAME,
  variableType: "currentItem",
  path,
  defaultValue: "",
  ...(format ? { [FORMAT_RESOLVER_KEY]: format } : {}),
});

/**
 * A bound column as a text node.
 *
 * Two GrapesJS constraints make this a helper rather than an inline object, the same
 * two the cover block documents: a bound text component must have **no children** —
 * `__innerHTML` returns `content` only when the component is childless — and it must be
 * `editable: false`, because the RTE's `set('content', '')` after a double-click
 * permanently drops the resolver.
 */
const boundColumn = (
  path: string,
  name: string,
  classes: string[],
  format?: ValueFormatSpec,
) => ({
  type: "text",
  editable: false,
  name,
  classes,
  attributes: { "data-agenda-field": path },
  content: row(path, format),
});

export const GjsPluginAgendaBlock: Plugin = (editor) => {
  editor.Components.addType("srg-comp-agenda-1", {
    model: {
      defaults: {
        name: "Agenda",
        [SRG_GROUP_PROP]: true,
        script,
        "script-props": ["utcOffset", "durationMinutes"],
        // `classes`, not `attributes.class` — the calendar anchor below carries
        // attribute resolvers, and this file keeps one convention so nobody has to
        // remember which nodes are the dangerous ones. See
        // `render/attribute-resolver.test.ts`.
        classes: ["srg-agenda", "w-full", "max-w-sm", "mx-auto", "p-4"],
        // Definition objects, never an HTML string.
        components: lockDefinitions([
          text("h3", "Rangkaian Acara", [
            "text-lg",
            "font-semibold",
            "text-center",
          ]),
          {
            type: "data-collection",
            name: "Acara",
            classes: ["srg-agenda-list", "flex", "flex-col", "gap-3", "pt-3"],
            dataResolver: {
              collectionId: AGENDA_FIELD_NAME,
              dataSource: {
                type: "data-variable",
                path: contentFieldPath(AGENDA_FIELD_NAME),
              },
            },
            components: [
              {
                /**
                 * Styled **by class**, never by id and never through `selectorsAdd`.
                 * Measured across save → reload → save: an id-keyed rule is cloned per
                 * row and accumulates on every save; a `selectorsAdd` rule is *wiped*
                 * the moment a second row renders (`components().reset()` runs
                 * `core:component-style-clear`); a class rule is stable.
                 */
                type: "data-collection-item",
                name: "Acara",
                classes: ["srg-agenda-item", "flex", "flex-col", "gap-1"],
                components: [
                  boundColumn("title", "Nama acara", [
                    "srg-agenda-title",
                    "font-medium",
                  ]),
                  /**
                   * ⚠️ **Formatted, and it was not.** This column published the
                   * stored string verbatim — a guest opening a real invitation
                   * read `2026-11-14T09:00` as the time of the akad. It is what
                   * [ADR 0034] was written for.
                   *
                   * Time only: the date is the invitation's, said once in the
                   * cover, and repeating it on every row of the schedule is
                   * noise. `HH.mm` rather than `HH:mm` because a full stop is the
                   * Indonesian convention.
                   *
                   * Note what is **not** touched: `data-agenda-at` on the
                   * calendar anchor below stays raw, because the block's script
                   * parses it with `naiveToEpoch`. Formatting a value a script
                   * consumes is the failure mode `plugins/ValueFormat` is
                   * deliberately unable to cause.
                   */
                  boundColumn(
                    "startAt",
                    "Waktu",
                    ["srg-agenda-when", "text-sm", "opacity-70"],
                    { kind: "date", pattern: "HH.mm" },
                  ),
                  boundColumn("place", "Lokasi", [
                    "srg-agenda-place",
                    "text-sm",
                    "opacity-70",
                  ]),
                  boundColumn("note", "Catatan", [
                    "srg-agenda-note",
                    "text-xs",
                    "opacity-60",
                  ]),
                  {
                    /**
                     * Everything the calendar URL needs, bound onto the anchor itself
                     * as per-row attribute resolvers — so the script reads one element
                     * and never walks the row, and a designer may restructure the row
                     * freely without breaking it.
                     *
                     * No `href` in the definition: it is computed, and a seeded `#`
                     * would be a dead link on a page whose JS has not run.
                     */
                    tagName: "a",
                    type: "text",
                    name: "Tambah ke kalender",
                    classes: [
                      "srg-agenda-calendar",
                      "text-sm",
                      "underline",
                      "self-start",
                    ],
                    attributes: {
                      "data-agenda": "calendar",
                      "data-agenda-title": row("title"),
                      "data-agenda-at": row("startAt"),
                      "data-agenda-until": row("endAt"),
                      "data-agenda-place": row("place"),
                      target: "_blank",
                      rel: "noopener noreferrer",
                    },
                    components: [
                      { type: "textnode", content: "Tambah ke kalender" },
                    ],
                  },
                ],
              },
            ],
          },
        ]),
        traits: [
          "name",
          UTC_OFFSET_TRAIT,
          {
            type: "number",
            name: "durationMinutes",
            label: "Durasi default (menit)",
            changeProp: true,
            default: 120,
            min: 15,
            max: 1440,
          },
        ],
      },
    },
  });

  editor.BlockManager.add("srg-agenda-1", {
    category: BLOCK_CATEGORY_SECTIONS,
    activate: true,
    select: true,
    label: "Agenda",
    media: `<svg viewBox="0 0 24 24"><path fill="currentColor" d="M19 4h-1V2h-2v2H8V2H6v2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2Zm0 16H5V10h14v10Zm0-12H5V6h14v2ZM7 12h5v5H7v-5Z"/></svg>`,
    content: { type: "srg-comp-agenda-1" },
  });

  /**
   * Declare the field the block binds to, on drop.
   *
   * `block:drag:stop` is a BlockManager event, so it fires only in the editor —
   * nothing on the render path can reach this. The id check means dropping any other
   * block is a no-op.
   */
  editor.on("block:drag:stop", (_component, block) => {
    if (block?.getId?.() !== "srg-agenda-1") return;
    ensureAgendaField(editor);
  });
};

const script = function (
  this: HTMLElement,
  props: { utcOffset?: string; durationMinutes?: number },
) {
  const root = this;

  /**
   * Every rendered row, found by attribute — so neither the number of rows nor a row's
   * internal structure matters. Read from the block root, never from inside the repeat:
   * `withUniqueIds` rewrites duplicate ids in the rendered string but skips `<script>`
   * bodies, so a script attached to a row would address row 1 forever.
   */
  const links = root.querySelectorAll<HTMLAnchorElement>(
    'a[data-agenda="calendar"]',
  );

  /**
   * Mirrors `naiveToEpoch` in `datetime/naive-datetime.ts`, which is the tested
   * original. A serialized script cannot import, so this is a copy — and it must agree
   * with the countdown block's copy, because two blocks on one page disagreeing about
   * what a stored date meant is worse than either being wrong alone.
   */
  const toEpoch = function (raw: string | null) {
    const value = (raw || "").trim();
    if (!value) return NaN;
    if (/(?:Z|[+-]\d{2}:\d{2})$/.test(value)) return new Date(value).getTime();
    const parts = value.split("T");
    if (!parts[0]) return NaN;
    const time = parts[1] || "00:00";
    return new Date(
      parts[0] +
        "T" +
        (time.length === 5 ? time + ":00" : time) +
        (props.utcOffset || "+07:00"),
    ).getTime();
  };

  /** `20261114T020000Z` — the only date format Google Calendar accepts. */
  const stamp = function (ms: number) {
    return new Date(ms)
      .toISOString()
      .replace(/[-:]/g, "")
      .replace(/\.\d{3}/, "");
  };

  /**
   * Mirrors `googleCalendarUrl` in `plugins/Agenda/calendar-url.ts`, which is the tested
   * original — the argument for Google Calendar over an `.ics` download lives there. A
   * serialized script cannot import, so this is a copy; the unit tests cover the URL and
   * the e2e spec covers the wiring between the two.
   *
   * No env branch, no listeners, no timers — and therefore **no re-entrancy guard**,
   * deliberately: setting the same `href` twice is idempotent, so a guard here would be
   * cargo cult. A guard exists to stop double-*binding*, and nothing is bound.
   */
  links.forEach((link) => {
    const start = toEpoch(link.getAttribute("data-agenda-at"));

    // No date, no link. A calendar entry at the epoch is worse than no button.
    if (Number.isNaN(start)) {
      link.hidden = true;
      return;
    }

    const end = toEpoch(link.getAttribute("data-agenda-until"));
    const minutes = Number(props.durationMinutes) > 0
      ? Number(props.durationMinutes)
      : 120;
    const finish =
      Number.isNaN(end) || end <= start ? start + minutes * 60000 : end;

    link.href =
      "https://calendar.google.com/calendar/render?action=TEMPLATE" +
      "&text=" +
      encodeURIComponent(link.getAttribute("data-agenda-title") || "Acara") +
      "&dates=" +
      stamp(start) +
      "/" +
      stamp(finish) +
      "&location=" +
      encodeURIComponent(link.getAttribute("data-agenda-place") || "");

    link.hidden = false;
  });
};
