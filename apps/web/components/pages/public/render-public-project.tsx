import { ReactElement } from "react";
import { notFound } from "next/navigation";
import { ProjectData } from "grapesjs";
import { renderProjectData, RenderEnv } from "@repo/editor/render";
import { createClient } from "@/components/pages/public/createClient";
import { UNDANGON_RUNTIME_PLUGINS } from "@/components/pages/editor/runtime-plugins";

export type PublicResource = "invitations" | "templates";

/**
 * Renders a published invitation/template headlessly and returns the styled
 * markup. Runs the runtime plugins (fonts, cover block) that opt into `env` via
 * `renderProjectData`, so preview/production stay consistent with the editor
 * and always emit CSS. `data-env` drives the cover block's runtime script.
 */
export async function renderPublicProject({
  resource,
  slug,
  env,
}: {
  resource: PublicResource;
  slug: string;
  env: RenderEnv;
}): Promise<ReactElement> {
  const { client } = await createClient();
  const res = await client.getOne<{ id: number; data: unknown }>({
    resource,
    id: 0,
    meta: { slug },
  });

  if (!res.data) {
    notFound();
  }

  const { html, css } = renderProjectData(res.data.data as ProjectData, {
    plugins: UNDANGON_RUNTIME_PLUGINS,
    env,
  });

  return (
    <div
      data-env={env}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: `<style>${css}</style>${html}` }}
    />
  );
}
