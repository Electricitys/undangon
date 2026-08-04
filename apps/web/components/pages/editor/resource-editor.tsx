"use client";

import { FC, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useCustomMutation } from "@refinedev/core";
import { toast } from "sonner";
import { ProjectData } from "@repo/editor/components/Editor/provider";
import { Media } from "@/components/providers/payload-types";
import { EditorSaveResult, UserEditor } from "@/components/pages/editor/editor";

export type EditorResource = "invitations" | "templates";

/** Minimal shape both `Invitation` and `Template` satisfy for the editor. */
export type EditorRecord = {
  id: string | number;
  title: string;
  slug?: string | null;
  data?: unknown;
};

type ResourceEditorConfig = {
  /** PATCH endpoint for the record. */
  updateUrl: (id: string | number) => string;
  /** Resource-specific persisted fields (e.g. templates map state → visibility). */
  extraValues?: (result: EditorSaveResult) => Record<string, unknown>;
  /** Public preview route for the record's slug. */
  previewPath: (slug: string) => string;
  /** Where the editor returns to on exit. */
  exitPath: (id: string | number) => string;
  /** Human label used in toasts, e.g. "invitation". */
  label: string;
};

const VISIBILITY_MAP: Record<ProjectData["state"], string> = {
  production: "public",
  draft: "private",
};

const CONFIGS: Record<EditorResource, ResourceEditorConfig> = {
  invitations: {
    updateUrl: (id) => `/invitations/update-invitation/${id}`,
    previewPath: (slug) => `/i/${slug}/preview`,
    exitPath: (id) => `/invitations/edit/${id}`,
    label: "invitation",
  },
  templates: {
    updateUrl: (id) => `/templates/update-template/${id}`,
    extraValues: (result) => ({
      visibility: VISIBILITY_MAP[result.projectData.state],
    }),
    previewPath: (slug) => `/t/${slug}/preview`,
    exitPath: (id) => `/templates/edit/${id}`,
    label: "template",
  },
};

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

type ResourceEditorProps = {
  resource: EditorResource;
  record: EditorRecord;
  assets: Media[];
};

/**
 * Single config-driven editor wrapper for invitations and templates. Keyed by a
 * serializable `resource` string so a server component can render it directly
 * (the per-resource config — which holds functions — lives here on the client).
 * Save, publish and exit all persist through one `mutateAsync` path.
 */
export const ResourceEditor: FC<ResourceEditorProps> = ({
  resource,
  record,
  assets,
}) => {
  const route = useRouter();
  const { mutateAsync } = useCustomMutation();
  const config = CONFIGS[resource];

  const persist = useCallback(
    async (value: EditorSaveResult) => {
      await mutateAsync({
        method: "patch",
        url: config.updateUrl(record.id),
        values: {
          assets: [],
          title: value.projectData.title,
          data: value.projectData,
          thumbnailAsset: value.previewImage,
          ...config.extraValues?.(value),
        },
      });
    },
    [config, record.id, mutateAsync],
  );

  return (
    <UserEditor
      title={record.title}
      slug={record.slug as string}
      projectData={record.data as ProjectData}
      publicAssets={assets}
      userAssets={[]}
      onSave={async (value) => {
        await persist(value);
        toast.success(`Successfully saved ${config.label}`, {
          richColors: true,
          description: `${capitalize(config.label)} "${record.slug}" has been saved successfully.`,
        });
      }}
      onPublish={async (value) => {
        await persist(value);
        const published = value.projectData.state === "production";
        toast.success(
          published
            ? `${capitalize(config.label)} published`
            : `${capitalize(config.label)} unpublished`,
          {
            richColors: true,
            description: `${capitalize(config.label)} "${record.slug}" is now ${
              published ? "live" : "a draft"
            }.`,
          },
        );
      }}
      onPreview={() => route.push(config.previewPath(record.slug as string))}
      onExit={async (value) => {
        if (value) await persist(value);
        route.replace(config.exitPath(record.id));
      }}
    />
  );
};
