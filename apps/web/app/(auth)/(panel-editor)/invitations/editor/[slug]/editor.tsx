"use client";

import { FC, useCallback } from "react";
import { ProjectData } from "@repo/editor/components/Editor/provider";
import { Invitation, Media } from "@/components/providers/payload-types";
import { useCustomMutation } from "@refinedev/core";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import { EditorSaveResult, UserEditor } from "@/components/pages/editor/editor";

type EditorWrapperProps = {
  invitation: Invitation;
  assets: Media[];
};

export const EditorWrapper: FC<EditorWrapperProps> = ({
  invitation,
  assets,
}) => {
  const route = useRouter();
  const { mutateAsync: handleCustomMutate } = useCustomMutation();

  const handleSave = useCallback(
    async (value: EditorSaveResult) => {
      const data = await handleCustomMutate({
        method: "patch",
        url: `/invitations/update-invitation/${invitation.id}`,
        values: {
          assets: [],
          title: value.projectData.title,
          data: value.projectData,
          thumbnailAsset: value.previewImage,
        },
      });
      const response = data?.data as Invitation;
      toast.success("Successfully saved invitation", {
        richColors: true,
        description: `Invitation "${response?.slug}" has been saved successfully.`,
      });
    },
    [invitation],
  );

  const handlePreview = () => {
    route.push(`/t/${invitation.slug}/preview`);
  };

  return (
    <UserEditor
      title={invitation.title}
      slug={invitation.slug as string}
      projectData={invitation.data as ProjectData}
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
        route.replace(`/invitations/edit/${invitation.id}`);
      }}
    />
  );
};
