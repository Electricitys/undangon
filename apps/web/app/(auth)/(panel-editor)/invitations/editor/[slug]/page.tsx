import { Invitation, Media } from "@/components/providers/payload-types";
import { EditorWrapper } from "./editor";
import { serverDataProvider } from "@/components/providers/server-side-data-provider";

// export const dynamic = "force-dynamic";

const client = serverDataProvider();

export default async function EditorPage(props: {
  params: Promise<{ slug: string }>;
}) {
  const params = await props.params;
  const invitation = await client.getOne<Invitation>({
    resource: "invitations",
    id: 100,
    meta: {
      slug: params.slug,
    },
  });

  const media = await client.getList<Media>({
    resource: "media",
  });

  return (
    <div className="fixed inset-0">
      <EditorWrapper invitation={invitation.data} assets={media.data} />
    </div>
  );
}
