import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { cookies } from "next/headers";
import { PAYLOAD_TOKEN_KEY } from "@/components/constants";
import { Header } from "@/components/pages/welcome/header";
import { Footer } from "@/components/pages/welcome/footer";
import { legalDocsByGroup } from "@/components/pages/legal/documents";
import {
  LEGAL_EFFECTIVE_DATE,
  PRIVACY_EMAIL,
  SITE_URL,
} from "@/components/pages/legal/legal-meta";

const description =
  "Every legal and trust document for Undangon in one place — privacy, terms, cookies, data processing, sub-processors, security and accessibility.";

export const metadata: Metadata = {
  title: "Legal & Trust",
  description,
  alternates: { canonical: `${SITE_URL}/legal` },
  openGraph: {
    title: "Legal & Trust · Undangon",
    description,
    url: `${SITE_URL}/legal`,
  },
};

export default async function LegalIndexPage() {
  const cookieStore = await cookies();
  const token = cookieStore.get(PAYLOAD_TOKEN_KEY);

  const groups = [
    {
      title: "Legal agreements",
      blurb:
        "The terms that govern your use of Undangon and what we do with personal data.",
      docs: legalDocsByGroup("legal"),
    },
    {
      title: "Trust & transparency",
      blurb:
        "The operational detail behind those terms — who touches your data, how it is protected, and who can use the product.",
      docs: legalDocsByGroup("trust"),
    },
  ];

  return (
    <div className="min-h-screen bg-background">
      <Header isAuth={!!token?.value} />

      <main className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-16 md:py-24">
        <header className="mb-16 max-w-2xl">
          <h1 className="text-4xl md:text-5xl font-bold text-foreground tracking-tight text-balance mb-6">
            Legal &amp; Trust
          </h1>
          <p className="text-lg text-muted-foreground text-pretty mb-4">
            Everything we&apos;re contractually and legally bound to, written to
            be read rather than skimmed past. Our documents follow{" "}
            <strong className="text-foreground">
              Indonesia&apos;s Personal Data Protection Law (UU No. 27/2022)
            </strong>{" "}
            and are structured along{" "}
            <strong className="text-foreground">GDPR</strong> lines, so users
            outside Indonesia get the same disclosures.
          </p>
          <p className="text-sm text-muted-foreground">
            All documents effective {LEGAL_EFFECTIVE_DATE}.
          </p>
        </header>

        <div className="space-y-16">
          {groups.map((group) => (
            <section key={group.title}>
              <h2 className="text-2xl font-semibold text-foreground mb-2">
                {group.title}
              </h2>
              <p className="text-muted-foreground mb-8">{group.blurb}</p>
              <div className="grid sm:grid-cols-2 gap-4">
                {group.docs.map((doc) => (
                  <Link
                    key={doc.slug}
                    href={`/${doc.slug}`}
                    className="group p-6 rounded-2xl bg-card border border-border hover:border-primary/50 hover:shadow-lg hover:shadow-primary/5 transition-all duration-300"
                  >
                    <h3 className="font-semibold text-foreground mb-2 flex items-center gap-2">
                      {doc.title}
                      <ArrowRight className="w-4 h-4 text-primary opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all" />
                    </h3>
                    <p className="text-sm text-muted-foreground leading-relaxed">
                      {doc.summary}
                    </p>
                  </Link>
                ))}
              </div>
            </section>
          ))}
        </div>

        <div className="mt-16 p-8 rounded-2xl bg-accent border border-border">
          <h2 className="text-xl font-semibold text-foreground mb-3">
            Can&apos;t find what you need?
          </h2>
          <p className="text-muted-foreground mb-4">
            Privacy requests, data exports, deletion, and questions about any of
            the above go to a human, not a ticket queue.
          </p>
          <a
            href={`mailto:${PRIVACY_EMAIL}`}
            className="text-primary font-medium inline-flex items-center gap-2 hover:gap-3 transition-all"
          >
            {PRIVACY_EMAIL} <ArrowRight className="w-4 h-4" />
          </a>
        </div>
      </main>

      <Footer />
    </div>
  );
}
