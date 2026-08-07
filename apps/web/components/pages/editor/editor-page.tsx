import { ReactElement } from "react";
import { authedServerClient } from "@/components/providers/server-auth";
import {
  EditorRecord,
  EditorResource,
  ResourceEditor,
} from "@/components/pages/editor/resource-editor";

/**
 * Shared server loader for the panel editor. Fetches the record as the
 * logged-in user (per-user access control) and mounts the config-driven
 * {@link ResourceEditor}. Redirects to /login (with a return path) when the
 * session is missing/expired. Both editor routes are thin callers of this.
 *
 * Assets are deliberately *not* loaded here — the asset panel fetches them
 * client-side, paginated and scoped to the active space
 * (`components/asset-library`).
 */
export async function EditorPage({
  resource,
  slug,
}: {
  resource: EditorResource;
  slug: string;
}): Promise<ReactElement> {
  const client = await authedServerClient(`/${resource}/editor/${slug}`);

  const record = await client.getOne<EditorRecord>({
    resource,
    id: 100,
    meta: { slug },
  });

  return (
    <div className="fixed inset-0">
      <ResourceEditor resource={resource} record={record.data} />
    </div>
  );
}
