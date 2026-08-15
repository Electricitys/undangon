import type { Plugin } from "grapesjs";
import {
  BLOCK_CATEGORY_SECTIONS,
  lockDefinitions,
  SRG_GROUP_PROP,
} from "../../blocks";
import { contentFieldPath } from "../../content-fields";
import { UTC_OFFSET_TRAIT } from "../../datetime/naive-datetime";
import { EVENT_DATE_FIELD } from "./event-date-field";

/**
 * *Menuju Hari Bahagia* — a live countdown to the event.
 *
 * ## Why this has to be a block and cannot be generated markup
 *
 * A ticking clock needs a `script`, and a `script` needs a registered component type.
 * Generated markup can produce a beautiful static date; it cannot produce a number
 * that changes. This is the same argument that makes the RSVP form a block rather than
 * something the AI generator authors — and it is the clearest case of the five, because
 * there is no partial version.
 *
 * ## The target date, and the trap around it
 *
 * There is no event date on `invitations` and no `invitation` data source, so the only
 * source is a `date`/`datetime` **content field** — which means the block ships bound
 * to `content.values.eventDate` out of the box, the same reasoning the cover block
 * gives for shipping its greeting bound: a designer gets the convention for free,
 * unbinding is one click, and inventing it is not.
 *
 * A date is neither text nor an image, so it cannot go through the bind picker (which
 * writes only `content` and `src`). It rides on a **custom attribute** instead.
 *
 * ⚠️⚠️ **Hence `classes`, not `attributes: { class: [...] }`.** `Component.initClasses`
 * lifts `class` out of `attributes` with a plain `set('attributes', restAttr)` built
 * from **already-evaluated** values, which makes the resolver watcher drop its listener
 * — so the binding is silently converted to a literal date, and *that literal is what
 * gets saved*. The HTML still renders correctly, so nothing catches it. Measured and
 * pinned in `render/attribute-resolver.test.ts`. Every other block in this repo uses
 * `attributes.class`; this file uses `classes` throughout so nobody has to remember
 * which nodes are the dangerous ones.
 *
 * ## The finished state is markup, not a message
 *
 * An invitation stays up for years, so "the event has passed" is this block's
 * **long-run** state — the one it will spend most of its life in — not an edge case. It
 * gets real, layout-able markup rather than a string in a text input.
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

/** The conventional field the block ships bound to. Declared in `event-date-field.ts`. */
export const COUNTDOWN_FIELD_NAME = EVENT_DATE_FIELD.name;

/**
 * One unit — value plus label, independently selectable and stylable, found by
 * `data-countdown` so retranslating or reordering the labels cannot break the script.
 *
 * Seeded with a real `"00"` rather than blank: it is what a guest with JavaScript
 * disabled sees, and it is what the designer measures their layout against.
 */
const unit = (key: string, label: string) => ({
  tagName: "div",
  name: label,
  classes: [
    "srg-countdown-unit",
    `srg-countdown-${key}`,
    "flex",
    "flex-col",
    "items-center",
    "min-w-14",
  ],
  components: [
    {
      tagName: "span",
      type: "text",
      classes: [
        "srg-countdown-value",
        "text-2xl",
        "font-semibold",
        "tabular-nums",
      ],
      attributes: { "data-countdown": key },
      components: [{ type: "textnode", content: "00" }],
    },
    {
      tagName: "span",
      type: "text",
      classes: ["srg-countdown-label", "text-xs", "opacity-70"],
      attributes: { "data-countdown-label": key },
      components: [{ type: "textnode", content: label }],
    },
  ],
});

export const GjsPluginCountdownBlock: Plugin = (editor) => {
  editor.Components.addType("srg-comp-countdown-1", {
    model: {
      defaults: {
        name: "Countdown",
        [SRG_GROUP_PROP]: true,
        script,
        "script-props": ["utcOffset", "padDigits", "previewState"],

        // ⚠️ `classes`, NOT `attributes: { class: [...] }` — see the docblock. Putting
        // them in `attributes` alongside the resolver below destroys the binding on
        // save, silently.
        classes: ["srg-countdown", "w-full", "max-w-sm", "mx-auto", "p-4"],

        /**
         * The target datetime, bound out of the box. Resolves to `""` — never to the
         * literal path — for a project that has not declared the field, which is what
         * lets the script fall cleanly into its no-date state.
         */
        attributes: {
          "data-target-at": {
            type: "data-variable",
            path: contentFieldPath(COUNTDOWN_FIELD_NAME),
            defaultValue: "",
          },
        },

        // Definition objects, never an HTML string: a string `components` is parsed
        // through DOMParser, which does not exist in Node, so it renders on the canvas
        // and 500s the published page once placed.
        components: lockDefinitions([
          text("h3", "Menuju Hari Bahagia", [
            "text-lg",
            "font-semibold",
            "text-center",
          ]),
          {
            /**
             * ⚠️ Every attribute the script writes lives on **this** node, never on the
             * block root.
             *
             * `ComponentView.updateAttributes` begins with `__clearAttributes()` — it
             * strips every attribute off the root element and re-sets them from the
             * model — and it fires whenever the bound `data-target-at` re-resolves. A
             * `data-countdown-state` written to the root would be wiped, and the script
             * is *not* re-run on an attribute change (`renderAttributes` never calls
             * `updateScript`). On a child it survives.
             */
            tagName: "div",
            name: "States",
            classes: ["srg-countdown-states"],
            attributes: {
              "data-countdown": "states",
              "data-countdown-state": "counting",
            },
            components: [
              {
                tagName: "div",
                name: "Counting",
                classes: [
                  "srg-countdown-units",
                  "flex",
                  "justify-center",
                  "gap-3",
                  "pt-2",
                ],
                attributes: { "data-countdown": "counting" },
                components: [
                  unit("days", "Hari"),
                  unit("hours", "Jam"),
                  unit("minutes", "Menit"),
                  unit("seconds", "Detik"),
                ],
              },
              {
                // The long-run state, with real markup. See the docblock.
                tagName: "div",
                name: "Finished",
                classes: ["srg-countdown-finished", "text-center", "pt-2"],
                attributes: { "data-countdown": "finished", hidden: "true" },
                components: [
                  text("p", "Terima kasih atas doa dan kehadiran Anda.", [
                    "text-sm",
                  ]),
                ],
              },
              {
                /**
                 * No date set. Deliberately a sentence that is pleasant and true either
                 * way — this is what a guest sees if the customer never filled the date
                 * in, and "Tanggal belum diisi" would be an error message on somebody's
                 * wedding page.
                 */
                tagName: "div",
                name: "No date yet",
                classes: ["srg-countdown-unset", "text-center", "pt-2"],
                attributes: { "data-countdown": "unset", hidden: "true" },
                components: [
                  text("p", "Sampai jumpa di hari bahagia.", ["text-sm"]),
                ],
              },
            ],
          },
        ]),

        traits: [
          "name",
          UTC_OFFSET_TRAIT,
          {
            type: "checkbox",
            name: "padDigits",
            label: "Pad single digits (09, not 9)",
            changeProp: true,
            default: true,
          },
          {
            // Editor-only. Every option is a state a real page reaches; picking one
            // paints it so its elements are visible, selectable and stylable. The
            // branch that reads it returns before any runtime code, so no property on
            // this block can change what a guest sees.
            type: "select",
            name: "previewState",
            label: "Preview state (editor only)",
            changeProp: true,
            default: "counting",
            options: [
              { id: "counting", name: "Counting — 128 hari" },
              { id: "soon", name: "Nearly there — single digits" },
              { id: "finished", name: "Finished — the event has passed" },
              { id: "unset", name: "No date set yet" },
            ],
          },
        ],
      },
    },
  });

  editor.BlockManager.add("srg-countdown-1", {
    category: BLOCK_CATEGORY_SECTIONS,
    activate: true,
    select: true,
    label: "Countdown",
    media: `<svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm0 18a8 8 0 1 1 0-16 8 8 0 0 1 0 16Zm1-13v5.6l4.2 2.5-.8 1.3L11 13V7h2Z"/></svg>`,
    content: { type: "srg-comp-countdown-1" },
  });
};

const script = function (
  this: HTMLElement,
  props: { utcOffset?: string; padDigits?: boolean; previewState?: string },
) {
  const root = this;
  const doc = root.ownerDocument;
  const win = doc.defaultView;

  const part = (name: string) =>
    root.querySelector<HTMLElement>(`[data-countdown="${name}"]`);

  const states = part("states");
  const counting = part("counting");
  const finished = part("finished");
  const unset = part("unset");

  const show = (which: string) => {
    if (counting) counting.hidden = which !== "counting";
    if (finished) finished.hidden = which !== "finished";
    if (unset) unset.hidden = which !== "unset";
    // The styling hook, on a child — never the root. See the addType comment.
    if (states) states.setAttribute("data-countdown-state", which);
  };

  const pad = (value: number) => {
    const digits = String(value);
    if (props.padDigits === false) return digits;
    return digits.length < 2 ? "0" + digits : digits;
  };

  const write = (key: string, value: number) => {
    const el = root.querySelector<HTMLElement>(`[data-countdown="${key}"]`);
    // textContent, never innerHTML.
    if (el) el.textContent = key === "days" ? String(value) : pad(value);
  };

  const paint = (remaining: number) => {
    const seconds = Math.max(0, Math.floor(remaining / 1000));
    write("days", Math.floor(seconds / 86400));
    write("hours", Math.floor((seconds % 86400) / 3600));
    write("minutes", Math.floor((seconds % 3600) / 60));
    write("seconds", seconds % 60);
  };

  // No `[data-env]` in the document means **the editor canvas** — that attribute is
  // stamped only by `renderPublicProject`. Defaulting the absent case to
  // `"production"` was a real shipped bug on two earlier blocks.
  const wrapper = doc.querySelector("[data-env]");
  const env = wrapper ? wrapper.getAttribute("data-env") || "production" : "editor";

  // ── Editor: one frozen, deterministic state. No clock, no interval. ─────────
  if (env === "editor") {
    const state = props.previewState || "counting";
    if (state === "finished") {
      show("finished");
      return;
    }
    if (state === "unset") {
      show("unset");
      return;
    }
    show("counting");
    // "soon" exists because the layout that actually breaks is a box whose width
    // jumps when a two-digit value becomes one — worth being able to see.
    paint(
      state === "soon"
        ? ((9 * 24 + 8) * 3600 + 7 * 60 + 6) * 1000 // 9 hari 08:07:06
        : ((128 * 24 + 17) * 3600 + 45 * 60 + 12) * 1000, // 128 hari 17:45:12
    );
    return;
  }

  // ── Runtime ────────────────────────────────────────────────────────────────
  //
  // The **resolved** attribute: in preview and production the binding was already
  // resolved server-side inside `renderProjectData`, so this is a plain string.
  const raw = (root.getAttribute("data-target-at") || "").trim();

  /**
   * Mirrors `naiveToEpoch` in `datetime/naive-datetime.ts`, which is the tested
   * original. A serialized script cannot import, so this is a copy.
   *
   * A naive string is stamped with the **event's** offset, not the viewer's. Without
   * that, `"2026-11-14T09:00"` is parsed in the reader's own zone — so a relative
   * abroad sees a countdown hours out — and a date-only `"2026-11-14"` is parsed as
   * UTC, i.e. seven hours early for everybody.
   */
  const target = (function () {
    if (!raw) return NaN;
    if (/(?:Z|[+-]\d{2}:\d{2})$/.test(raw)) return new Date(raw).getTime();
    const parts = raw.split("T");
    if (!parts[0]) return NaN;
    const time = parts[1] || "00:00";
    return new Date(
      parts[0] +
        "T" +
        (time.length === 5 ? time + ":00" : time) +
        (props.utcOffset || "+07:00"),
    ).getTime();
  })();

  if (!raw || Number.isNaN(target)) {
    show("unset");
    return;
  }

  /**
   * ⚠️ The interval, and the two things that make cleaning it up subtle.
   *
   * There is deliberately **no `__srgBound` boolean** here. Two reasons: the script
   * *must* be allowed to re-run on the same element, because that is how a changed
   * `utcOffset` takes effect; and a boolean would not stop the leak anyway.
   *
   * Guard 1 — the same element. `updateScript` re-runs the script against the same
   * element on a re-render, so a handle parked on it lets the second run clear the
   * first run's timer.
   *
   * Guard 2 — the element GrapesJS **threw away**, which guard 1 cannot see.
   * `ComponentView.reset()` builds a brand-new element and replaces the old one, and
   * it runs on `rerender`, which fires on every `script-props` change — i.e. every
   * flip of `previewState` or `utcOffset`. The old element is detached and its handle
   * is gone with it, but its interval is still scheduled and still holding the
   * detached node: one forever-ticking timer per flip. `isConnected` makes every timer
   * clean itself up within a tick, whichever element GrapesJS is currently holding.
   *
   * This is why the cover block's `internals.__srgDialog` pattern is not copied. It has
   * the same hole — after a reset it reads the handle off the *new* element and so
   * never removes the old listeners — but a stale listener whose `contains` check fails
   * is inert, whereas a stale interval is not.
   */
  type Internals = HTMLElement & { __srgCountdown?: number };
  const internals = root as Internals;
  if (internals.__srgCountdown && win) win.clearInterval(internals.__srgCountdown);

  const remaining = target - Date.now();

  // An invitation that is years old starts here and never schedules a timer at all.
  if (remaining <= 0) {
    show("finished");
    return;
  }

  show("counting");
  paint(remaining);

  if (!win) return;

  internals.__srgCountdown = win.setInterval(() => {
    if (!root.isConnected) {
      win.clearInterval(internals.__srgCountdown!);
      return;
    }
    const left = target - Date.now();
    if (left <= 0) {
      win.clearInterval(internals.__srgCountdown!);
      show("finished");
      return;
    }
    paint(left);
  }, 1000);
};
