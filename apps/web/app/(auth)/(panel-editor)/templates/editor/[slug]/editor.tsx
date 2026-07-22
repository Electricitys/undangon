"use client";

import { FC, useCallback } from "react";
import { ProjectData } from "@repo/editor/components/Editor/provider";
import { Media, Template } from "@/components/providers/payload-types";
import { useCustomMutation } from "@refinedev/core";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import { EditorSaveResult, UserEditor } from "@/components/pages/editor/editor";

type EditorWrapperProps = {
  template: Template;
  assets: Media[];
};

const VISIBILITY_MAP = {
  production: "public",
  draft: "private",
};

export const EditorWrapper: FC<EditorWrapperProps> = ({ template, assets }) => {
  const route = useRouter();
  const { mutate: handleCustomMutate } = useCustomMutation();

  const handleSave = useCallback(
    async (value: EditorSaveResult) => {
      return await new Promise((resolve, reject) => {
        handleCustomMutate(
          {
            method: "patch",
            url: `/templates/update-template/${template.id}`,
            values: {
              visibility: VISIBILITY_MAP[value.projectData.state],
              assets: [],
              title: value.projectData.title,
              data: value.projectData,
              thumbnailAsset: value.previewImage,
            },
          },
          {
            onSettled: (data) => {
              const template = data?.data as Template;
              toast.success("Successfully saved template", {
                richColors: true,
                description: `Template "${template?.slug}" has been saved successfully.`,
              });
              resolve(template);
            },
            onError: reject,
          },
        );
      });
    },
    [template],
  );

  const handlePreview = () => {
    route.push(`/t/${template.slug}/preview`);
  };

  return (
    <UserEditor
      title={template.title}
      slug={template.slug as string}
      projectData={template.data as ProjectData}
      publicAssets={assets}
      userAssets={[]}
      onSave={async (value) => {
        await handleSave(value);
      }}
      onPreview={handlePreview}
      onPublish={async () => {
        // no-op
      }}
      onExit={async () => {
        route.replace(`/templates/edit/${template.id}`);
      }}
    />
  );
};
