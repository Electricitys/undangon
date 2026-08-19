"use client";

import type { ContentFieldPresetDoc } from "@repo/editor/content-fields/presets";
import { clientSDK } from "@/components/providers/client-sdk";
import type { ContentFieldPreset } from "@/components/providers/payload-types";

/**
 * Loads the admin-managed default field sets for the Content Fields panel.
 *
 * Lives here rather than in `@repo/editor` for the same reason the asset manager
 * and block library plugins do: that package has no Refine, no session and no
 * business knowing the API's URLs. The panel takes a callback and stays a pure
 * renderer.
 *
 * **Module-level, so the reference is stable.** It is passed into a plugin object
 * that is handed to GrapesJS; a new function identity on every render would churn
 * the plugin array on a surface where that is expensive.
 *
 * Read access is any signed-in user, narrowed server-side to `isActive` rows for
 * non-admins — so this deliberately sends no filter of its own.
 *
 * The generated `ContentFieldPreset` is passed straight to the editor's
 * structural `ContentFieldPresetDoc`, which is what keeps the two schemas honest:
 * a shape change that matters fails to compile here.
 */
export const loadContentFieldPresets = async (): Promise<
  ContentFieldPresetDoc[]
> => {
  const res = await clientSDK().find(
    {
      collection: "content-field-presets",
      limit: 50,
      depth: 0,
      sort: "category",
    },
    { credentials: "include" },
  );

  return (res.docs ?? []) as ContentFieldPreset[];
};
