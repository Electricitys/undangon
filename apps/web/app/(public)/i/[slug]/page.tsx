import { ReactElement } from "react";
import { fetchPublicDoc } from "@/components/pages/public/public-doc";
import { renderPublicProject } from "@/components/pages/public/render-public-project";
import { SITE_URL } from "@/components/pages/legal/legal-meta";

export const dynamic = "force-dynamic";
export const revalidate = 120;

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};

/** `?to=<code>` addresses the page to one guest. First value wins. */
const guestCode = (value: string | string[] | undefined): string | null => {
  if (Array.isArray(value)) return value[0] ?? null;
  return value || null;
};

export async function generateMetadata({ params, searchParams }: Props) {
  const { slug } = await params;
  const doc = await fetchPublicDoc("invitations", slug);
  if (!doc) {
    return { title: "Not Found", description: "No invitation found" };
  }

  const addressed = Boolean(guestCode((await searchParams).to));
  const description = doc.description || `You are invited to ${doc.title}`;

  return {
    title: `${doc.title} - Undangon`,
    description,
    // The picture a chat app draws when this link is pasted — which is how an
    // invitation is actually delivered. The API already resolved cover-then-
    // snapshot; absolute because Open Graph consumers do not resolve relative
    // URLs. Identical for an addressed link and a bare one: it carries no guest
    // data, so there is nothing here for `?to=` to leak.
    ...(doc.shareImageUrl
      ? {
          openGraph: {
            title: doc.title ?? "Undangon",
            description,
            type: "website",
            images: [{ url: `${SITE_URL}${doc.shareImageUrl}` }],
          },
        }
      : {}),
    // A personalised URL carries somebody's guest code, which is a capability:
    // whoever holds it can read that guest's name and answer on their behalf. It
    // must never end up in an index. `app/robots.ts` already disallows `/i/`, so
    // this is a second, per-page guarantee that does not depend on a crawler
    // honouring robots.txt.
    ...(addressed && { robots: { index: false, follow: false } }),
  };
}

export default async function InvitationPage({
  params,
  searchParams,
}: Props): Promise<ReactElement> {
  const { slug } = await params;
  return renderPublicProject({
    resource: "invitations",
    slug,
    env: "production",
    guestCode: guestCode((await searchParams).to),
  });
}
