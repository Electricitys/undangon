import { ReactNode } from "react";
import Link from "next/link";
import { Header } from "@/components/pages/welcome/header";
import { Footer } from "@/components/pages/welcome/footer";
import { LegalDocMeta } from "./documents";
import { LEGAL_EFFECTIVE_DATE } from "./legal-meta";

export type LegalSection = {
  /** Anchor id. Stable — external policies and DPAs get cited by anchor. */
  id: string;
  heading: string;
  body: ReactNode;
};

/**
 * The one shell every legal document renders through: title, effective date,
 * a generated table of contents, and typographic defaults for plain JSX.
 *
 * Because there is no Tailwind typography plugin in this app, prose styling is
 * applied with descendant variants on the content wrapper — so each document
 * writes ordinary `<p>`, `<ul>`, `<table>` markup and inherits consistent
 * spacing without repeating class strings nine times over.
 */
export function LegalArticle({
  doc,
  intro,
  sections,
  isAuth = false,
}: {
  doc: LegalDocMeta;
  /** Optional lead paragraph rendered above the table of contents. */
  intro?: ReactNode;
  sections: LegalSection[];
  isAuth?: boolean;
}) {
  return (
    <div className="min-h-screen bg-background">
      <Header isAuth={isAuth} />

      <main className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-16 md:py-24">
        <nav aria-label="Breadcrumb" className="mb-6 text-sm">
          <Link
            href="/legal"
            className="text-muted-foreground hover:text-foreground transition-colors"
          >
            Legal
          </Link>
          <span className="text-muted-foreground/50 px-2">/</span>
          <span className="text-foreground">{doc.title}</span>
        </nav>

        <header className="mb-10 pb-10 border-b border-border">
          <h1 className="text-3xl md:text-5xl font-bold text-foreground tracking-tight text-balance mb-4">
            {doc.title}
          </h1>
          <p className="text-lg text-muted-foreground text-pretty mb-6">
            {doc.summary}
          </p>
          <p className="text-sm text-muted-foreground">
            Effective{" "}
            <time dateTime="2026-08-07" className="text-foreground font-medium">
              {LEGAL_EFFECTIVE_DATE}
            </time>
          </p>
        </header>

        {intro && (
          <div className="mb-10 text-base text-foreground/80 leading-relaxed [&_p]:mb-4 [&_p:last-child]:mb-0 [&_strong]:text-foreground [&_strong]:font-semibold">
            {intro}
          </div>
        )}

        {/* Table of contents. Generated from `sections` so it can never drift
            out of step with the headings below it. */}
        <nav
          aria-label="On this page"
          className="mb-14 p-6 rounded-2xl bg-card border border-border"
        >
          <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground mb-4">
            On this page
          </h2>
          <ol className="space-y-2 text-sm">
            {sections.map((section, index) => (
              <li key={section.id} className="flex gap-3">
                <span className="text-muted-foreground/60 tabular-nums shrink-0">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <a
                  href={`#${section.id}`}
                  className="text-foreground/80 hover:text-primary transition-colors"
                >
                  {section.heading}
                </a>
              </li>
            ))}
          </ol>
        </nav>

        <div
          className="
            text-base text-foreground/80 leading-relaxed
            [&_p]:mb-4
            [&_a]:text-primary [&_a]:underline [&_a]:underline-offset-2 [&_a:hover]:no-underline
            [&_strong]:text-foreground [&_strong]:font-semibold
            [&_ul]:mb-4 [&_ul]:space-y-2 [&_ul]:pl-5 [&_ul]:list-disc
            [&_ol]:mb-4 [&_ol]:space-y-2 [&_ol]:pl-5 [&_ol]:list-decimal
            [&_li]:pl-1 [&_li::marker]:text-muted-foreground/60
            [&_h3]:text-lg [&_h3]:font-semibold [&_h3]:text-foreground [&_h3]:mt-8 [&_h3]:mb-3
            [&_table]:w-full [&_table]:mb-6 [&_table]:text-sm [&_table]:text-left
            [&_thead]:border-b [&_thead]:border-border
            [&_th]:py-3 [&_th]:pr-4 [&_th]:font-semibold [&_th]:text-foreground [&_th]:align-top
            [&_td]:py-3 [&_td]:pr-4 [&_td]:align-top [&_td]:border-b [&_td]:border-border/50
            [&_code]:text-sm [&_code]:font-mono [&_code]:bg-accent [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:rounded
          "
        >
          {sections.map((section, index) => (
            <section
              key={section.id}
              id={section.id}
              /* scroll-mt clears the sticky header when an anchor is followed. */
              className="scroll-mt-24 mb-12 last:mb-0"
            >
              <h2 className="text-xl md:text-2xl font-semibold text-foreground mb-4 flex gap-3">
                <span className="text-muted-foreground/50 tabular-nums shrink-0">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <span className="text-balance">{section.heading}</span>
              </h2>
              <div className="md:pl-10">{section.body}</div>
            </section>
          ))}
        </div>

        {/* Overflow table wrapper is applied per-document where needed; the
            responsive rule the artifact guidance asks for lives here so no
            document has to remember it. */}
      </main>

      <Footer />
    </div>
  );
}

/**
 * Wraps a wide table so it scrolls inside its own box instead of making the
 * whole page scroll sideways on a phone. Used by /sub-processors and
 * /cookie-policy, the two documents with real tables.
 */
export function LegalTable({ children }: { children: ReactNode }) {
  return <div className="overflow-x-auto -mx-4 px-4 md:mx-0 md:px-0">{children}</div>;
}
