import { ReactElement } from "react";
import { Media } from "@/components/providers/payload-types";
import { serverDataProvider } from "@/components/providers/server-side-data-provider";
import {
  EditorRecord,
  EditorResource,
  ResourceEditor,
} from "@/components/pages/editor/resource-editor";

const client = serverDataProvider();

/**
 * Shared server loader for the panel editor. Fetches the record + media and
 * mounts the config-driven {@link ResourceEditor}. Both the invitations and
 * templates editor routes are thin callers of this.
 */
export async function EditorPage({
  resource,
  slug,
}: {
  resource: EditorResource;
  slug: string;
}): Promise<ReactElement> {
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
