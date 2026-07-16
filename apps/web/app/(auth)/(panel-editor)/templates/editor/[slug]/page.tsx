"use client";

import { ReactElement } from "react";
import { Media, Template } from "@/components/providers/payload-types";
import { useList, useLogout, useShow } from "@refinedev/core";
import { useParams, useRouter } from "next/navigation";
import { LoadingOverlay } from "@/components/refine-ui/layout/loading-overlay";
import { EditorWrapper } from "./editor";
import { LoadingPage } from "@/components/pages/loading-page";
import Head from "next/head";
import { Button } from "@repo/ui/components/ui/button";

export const dynamic = 'force-dynamic';

export default function EditorPage(): ReactElement {
  const params = useParams();
  const router = useRouter();

  const logout = useLogout();
  const {
    result: template,
    query: { isLoading: templateLoading, error },
  } = useShow<Template>({
    resource: "templates",
    id: 100,
    meta: {
      slug: params.slug as string,
    },
  });

  const {
    result: media,
    query: { isLoading: mediaLoading },
  } = useList<Media>({
    resource: "media",
  });

  const handleLogout = async () => {
    await logout.mutate();
    router.replace("/login");
  };

  if (error) {
    return (
      <div className="fixed inset-0 flex items-center justify-center">
        <div className="flex flex-col gap-2 text-center">
          <div>{error.message}</div>
          <div>
            <Button onClick={handleLogout}>Login with another account</Button>
          </div>
        </div>
      </div>
    );
  }

  if (templateLoading || mediaLoading)
    return <LoadingPage label="Fetching data" />;

  return (
    <div className="fixed inset-0">
      <Head>
        <title>Template Editor</title>
      </Head>
      <LoadingOverlay loading={templateLoading}>
        {template && media.data && (
          <EditorWrapper template={template} assets={media.data} />
        )}
      </LoadingOverlay>
    </div>
  );
}
