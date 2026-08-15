// Relative + type-only on purpose, the same reasoning as `Columns/index.ts`: this
// module is pulled into the **server** render path via `runtime-plugins.ts`, and both
// `@repo/editor` and `@repo/editor/plugins` reach client-only components (the
// DataSources provider calls `createContext`), which fails the RSC build.
import type { Plugin } from "../../types/plugin";
import { GjsPluginAgendaBlock } from "./grapesjs-plugin";

/**
 * *Rangkaian Acara* — the customer's schedule, with *Add to calendar* per row.
 *
 * **`environments` must include all three.** The calendar `href` is computed at render
 * time from each row's resolved date, so without `production` every row publishes a
 * hidden link. The `block:drag:stop` listener that declares the `agenda` field is a
 * BlockManager event and so is inert outside the editor regardless.
 */
export const PluginAgendaBlock: Plugin = {
  name: "agenda-block",
  label: "Agenda Block",
  plugin: GjsPluginAgendaBlock,
  environments: ["editor", "preview", "production"],
};

export {
  AGENDA_FIELD,
  AGENDA_FIELD_NAME,
  ensureAgendaField,
} from "./agenda-field";
export {
  DEFAULT_DURATION_MINUTES,
  googleCalendarUrl,
  type CalendarEvent,
} from "./calendar-url";
