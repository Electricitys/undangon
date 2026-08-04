import { ReactElement } from "react";
import { Media } from "@/components/providers/payload-types";
import { authedServerClient } from "@/components/providers/server-auth";
import {
  EditorRecord,
  EditorResource,
  ResourceEditor,
} from "@/components/pages/editor/resource-editor";

/**
 * Shared server loader for the panel editor. Fetches the record + media as the
 * logged-in user (per-user access control) and mounts the config-driven
 * {@link ResourceEditor}. Redirects to /login (with a return path) when the
 * session is missing/expired. Both editor routes are thin callers of this.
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

  const media = await client.getList<Media>({ resource: "media" });

  return (
    <div className="fixed inset-0">
      <ResourceEditor
        resource={resource}
        record={record.data}
        assets={media.data}
      />
    </div>
  );
}
