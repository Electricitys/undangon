import { ReactElement } from "react";
import { notFound } from "next/navigation";
import { ProjectData } from "grapesjs";
import { renderProjectData, RenderEnv } from "@repo/editor/render";
import { optionalAuthedServerClient } from "@/components/providers/server-auth";
import {
  fetchPublicDoc,
  PublicResource,
} from "@/components/pages/public/public-doc";
import { UNDANGON_RUNTIME_PLUGINS } from "@/components/pages/editor/runtime-plugins";

/**
 * Renders a published invitation/template headlessly and returns the styled
 * markup. Runs the runtime plugins (fonts, cover block) that opt into `env` via
 * `renderProjectData`, so preview/production stay consistent with the editor
 * and always emit CSS. `data-env` drives the cover block's runtime script.
 *
 * The two environments authenticate differently, on purpose:
 * - **production** — anonymous, via the API's credential-free public endpoint,
 *   which only serves published documents.
 * - **preview** — as the signed-in user, because a preview may show unpublished
 *   work. Previously this used a shared service key, which let anyone view
 *   anyone else's drafts by guessing a slug.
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
  const loaded = await loadProjectData(resource, slug, env);
  if (!loaded) notFound();

  const { html, css } = renderProjectData(loaded.projectData, {
    plugins: UNDANGON_RUNTIME_PLUGINS,
    env,
    contentValues: loaded.contentValues,
  });

  return (
    <div
      data-env={env}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: `<style>${css}</style>${html}` }}
    />
  );
}

type LoadedProject = {
  projectData: ProjectData;
  /** Customer answers, merged into the reserved `content` data source at render. */
  contentValues: Record<string, unknown> | null;
};

const asContentValues = (value: unknown): Record<string, unknown> | null =>
  typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;

/**
 * Both branches must return `contentValues` alongside the project, or preview and
 * production diverge: preview reads the whole document as the owner and would
 * show the customer's answers, while production would fall back to the
 * designer's placeholders. The public endpoint whitelists `contentValues`
 * explicitly for this reason.
 */
const loadProjectData = async (
  resource: PublicResource,
  slug: string,
  env: RenderEnv,
): Promise<LoadedProject | null> => {
  if (env === "production") {
    const doc = await fetchPublicDoc(resource, slug);
    if (!doc?.data) return null;
    return {
      projectData: doc.data as ProjectData,
      contentValues: asContentValues(doc.contentValues),
    };
  }

  // Preview: only the owning team may see unpublished work.
  const client = await optionalAuthedServerClient();
  if (!client) return null;

  const res = await client
    .getOne<{ id: number; data: unknown; contentValues?: unknown }>({
      resource,
      id: 0,
      meta: { slug },
    })
    .catch(() => null);

  if (!res?.data?.data) return null;
  return {
    projectData: res.data.data as ProjectData,
    contentValues: asContentValues(res.data.contentValues),
  };
};
