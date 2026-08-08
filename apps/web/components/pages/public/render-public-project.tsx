import { ReactElement } from "react";
import { notFound } from "next/navigation";
import { ProjectData } from "grapesjs";
import { DataProvider } from "@refinedev/core";
import { renderProjectData, RenderEnv } from "@repo/editor/render";
import { optionalAuthedServerClient } from "@/components/providers/server-auth";
import {
  fetchPublicDoc,
  PublicResource,
} from "@/components/pages/public/public-doc";
import { UNDANGON_RUNTIME_PLUGINS } from "@/components/pages/editor/runtime-plugins";
import { Watermark } from "@/components/pages/public/watermark";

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
    <>
      <div
        data-env={env}
        suppressHydrationWarning
        dangerouslySetInnerHTML={{ __html: `<style>${css}</style>${html}` }}
      />
      {loaded.watermark && <Watermark />}
    </>
  );
}

type LoadedProject = {
  projectData: ProjectData;
  /** Customer answers, merged into the reserved `content` data source at render. */
  contentValues: Record<string, unknown> | null;
  /** Whether the free-plan badge belongs on this page. Templates never carry it. */
  watermark: boolean;
};

const asContentValues = (value: unknown): Record<string, unknown> | null =>
  typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;

/**
 * Both branches must return `contentValues` **and `watermark`** alongside the
 * project, or preview and production diverge: preview reads the whole document
 * as the owner and would show the customer's answers, while production would
 * fall back to the designer's placeholders. The public endpoint whitelists
 * `contentValues` and derives `watermark` explicitly for this reason.
 *
 * The badge is the same trap in a new place. Production gets it computed by the
 * API; preview has to ask for it separately, because the plain document read
 * returns `team` but knows nothing about that team's plan. Skipping it here
 * would mean a customer proofreads a clean page and publishes a badged one.
 */
const loadProjectData = async (
  resource: PublicResource,
  slug: string,
  env: RenderEnv,
): Promise<LoadedProject | null> => {
  // A template is a designer's artefact, not a published product — no badge.
  const badgeable = resource === "invitations";

  if (env === "production") {
    const doc = await fetchPublicDoc(resource, slug);
    if (!doc?.data) return null;
    return {
      projectData: doc.data as ProjectData,
      contentValues: asContentValues(doc.contentValues),
      // Fail closed: an older API that does not send the flag shows the badge.
      watermark: badgeable && doc.watermark !== false,
    };
  }

  // Preview: only the owning team may see unpublished work.
  const client = await optionalAuthedServerClient();
  if (!client) return null;

  const res = await client
    .getOne<{ id: number; data: unknown; contentValues?: unknown; team?: unknown }>({
      resource,
      id: 0,
      meta: { slug },
    })
    .catch(() => null);

  if (!res?.data?.data) return null;
  return {
    projectData: res.data.data as ProjectData,
    contentValues: asContentValues(res.data.contentValues),
    watermark: badgeable && (await previewWatermark(client, res.data.team)),
  };
};

const teamId = (value: unknown): number | null => {
  if (value == null) return null;
  if (typeof value === "object") return (value as { id?: number }).id ?? null;
  const id = Number(value);
  return Number.isFinite(id) ? id : null;
};

/**
 * Resolves the badge for a preview, as the signed-in user.
 *
 * Fails **closed** — a failed lookup shows the badge. Getting this backwards
 * would mean an outage silently upgrades every free page.
 */
const previewWatermark = async (
  client: DataProvider,
  team: unknown,
): Promise<boolean> => {
  const id = teamId(team);
  if (!id || !client.custom) return true;

  const res = await client
    .custom<{ entitlements?: { removeWatermark?: boolean } }>({
      url: `/teams/${id}/entitlements`,
      method: "get",
    })
    .catch(() => null);

  return !res?.data?.entitlements?.removeWatermark;
};
