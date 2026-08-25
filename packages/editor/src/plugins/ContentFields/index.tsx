import type { ReactNode } from "react";
import { Plugin } from "../../types/plugin";
import { ClipboardListIcon } from "lucide-react";
import { ContentFieldsPluginContent } from "./content";
import type { ContentFieldDef, ContentLayout } from "../../content-fields";
import type { ContentFieldPresetDoc } from "../../content-fields/presets";

export type ContentFieldsPluginOptions = {
  /**
   * The template's `templates.category`, so the panel can offer that category's
   * preset first. Absent for a surface with no record behind it.
   */
  category?: string | null;
  /**
   * Loads the `content-field-presets` rows.
   *
   * A callback rather than a fetch of our own: this package has no Refine and
   * must not learn the API's URLs — the same reason the asset manager and block
   * library plugins live in `apps/web`. Omit it and the preset affordances simply
   * do not render, which is what keeps `/testing-editor` working.
   *
   * Pass a **stable** reference (a module-level function). The plugin array is
   * handed to GrapesJS, so a new identity on every render would churn the editor.
   */
  loadPresets?: () => Promise<ContentFieldPresetDoc[]>;
  /**
   * Renders the customer's content form for the *Preview form* sheet — the
   * literal component the customer sees, injected for the same reason
   * `loadPresets` is: the real form lives in `apps/web` (react-hook-form, the
   * `FormInput` widgets), and this package must not import it. Omit it and the
   * preview button simply does not render.
   *
   * Same stable-reference warning as `loadPresets`.
   */
  renderFormPreview?: (
    fields: ContentFieldDef[],
    layout: ContentLayout,
  ) => ReactNode;
};

/**
 * Designer-side authoring for the content a customer must supply.
 *
 * Deliberately has **no** `plugin` (GrapesJS init) function: it contributes only
 * a sidebar panel, so `pluginsForEnv` — which requires `plugin` to be truthy —
 * skips it, and it can never leak into a headless preview/production render.
 *
 * Registered only in the *template* editor's plugin list. Customers fill these
 * fields through a form on their invitation, not by editing the schema.
 *
 * A factory rather than a constant because the panel needs to know which
 * category's defaults to offer; {@link PluginContentFields} keeps the old
 * zero-config form for callers that have nothing to tell it.
 */
export const contentFieldsPlugin = (
  options: ContentFieldsPluginOptions = {},
): Plugin => ({
  name: "content-fields",
  label: "Content Fields",
  icon: <ClipboardListIcon />,
  render: () => <ContentFieldsPluginContent {...options} />,
});

export const PluginContentFields: Plugin = contentFieldsPlugin();
