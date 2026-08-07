import type { Metadata } from "next";
import { cookies } from "next/headers";
import { ReactNode } from "react";
import { PAYLOAD_TOKEN_KEY } from "@/components/constants";
import { legalDoc } from "./documents";
import { LegalArticle, LegalSection } from "./legal-article";
import { SITE_URL } from "./legal-meta";

/**
 * Reads the auth cookie once and renders `LegalArticle`, so the nine legal
 * routes stay one-liners instead of each repeating the cookie dance.
 */
export async function LegalPageShell({
  slug,
  intro,
  sections,
}: {
  slug: string;
  intro?: ReactNode;
  sections: LegalSection[];
}) {
  const doc = legalDoc(slug);
  if (!doc) throw new Error(`Unknown legal document: ${slug}`);

  const cookieStore = await cookies();
  const token = cookieStore.get(PAYLOAD_TOKEN_KEY);

  return (
    <LegalArticle
      doc={doc}
      intro={intro}
      sections={sections}
      isAuth={!!token?.value}
    />
  );
}

/**
 * Builds the `metadata` export for a legal route from the registry, so the
 * `<title>`, description and canonical URL cannot disagree with the page.
 */
export function legalMetadata(slug: string): Metadata {
  const doc = legalDoc(slug);
  if (!doc) throw new Error(`Unknown legal document: ${slug}`);

  return {
    /* Bare title — the root layout's `title.template` appends "· Undangon". */
    title: doc.title,
    description: doc.summary,
    alternates: { canonical: `${SITE_URL}/${doc.slug}` },
    openGraph: {
      title: `${doc.title} · Undangon`,
      description: doc.summary,
      url: `${SITE_URL}/${doc.slug}`,
      type: "article",
    },
  };
}
