import type { Plugin } from "../../types/plugin";
import { GjsPluginValueFormat } from "./grapesjs-plugin";

/**
 * Formatting for a bound value — dates today, and the storage shape leaves room
 * for numbers later ([ADR 0034]).
 *
 * No panel: there is nothing global to configure. The format is chosen per
 * binding, in the Trait Manager beside the binding itself.
 *
 * ⚠️ **`production` is mandatory, not incidental.** The whole point is what a
 * guest reads, and a published page is rendered headlessly by
 * `renderProjectData`. Editor-only would format the canvas and publish the raw
 * `2026-11-14T09:00` — a designer would see it working and ship the bug.
 */
export const PluginValueFormat: Plugin = {
  name: "value-format",
  plugin: GjsPluginValueFormat,
  environments: ["editor", "preview", "production"],
};
