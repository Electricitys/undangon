import { Plugin } from "../../types/plugin";
import { ClipboardListIcon } from "lucide-react";
import { ContentFieldsPluginContent } from "./content";

/**
 * Designer-side authoring for the content a customer must supply.
 *
 * Deliberately has **no** `plugin` (GrapesJS init) function: it contributes only
 * a sidebar panel, so `pluginsForEnv` — which requires `plugin` to be truthy —
 * skips it, and it can never leak into a headless preview/production render.
 *
 * Registered only in the *template* editor's plugin list. Customers fill these
 * fields through a form on their invitation, not by editing the schema.
 */
export const PluginContentFields: Plugin = {
  name: "content-fields",
  label: "Content Fields",
  icon: <ClipboardListIcon />,
  render: () => <ContentFieldsPluginContent />,
};
