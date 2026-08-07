import Link from "next/link";
import { ArrowRight, Accessibility, Cookie, Lock, ShieldCheck } from "lucide-react";

/**
 * The bridge from the marketing page to the legal pages. Compliance documents
 * that only appear in footer small print signal an afterthought; surfacing them
 * as a section is what separates a professional SaaS landing page from a
 * template.
 *
 * Every claim here is one the linked document has to actually back up — keep
 * the two in step.
 */
const pillars = [
  {
    icon: Lock,
    title: "Privacy by default",
    description:
      "No analytics, no advertising trackers, no profiling of you or your guests. Two cookies, both strictly necessary.",
    href: "/privacy-policy",
    linkLabel: "Read the privacy policy",
  },
  {
    icon: ShieldCheck,
    title: "Security you can check",
    description:
      "Hashed passwords, short-lived HTTP-only sessions, per-space authorisation enforced on the server — and a published list of what isn't done yet.",
    href: "/security",
    linkLabel: "See our security posture",
  },
  {
    icon: Cookie,
    title: "Named sub-processors",
    description:
      "Every third party that touches your data is listed, with 30 days' notice before that list changes.",
    href: "/sub-processors",
    linkLabel: "View sub-processors",
  },
  {
    icon: Accessibility,
    title: "Readable by everyone",
    description:
      "WCAG 2.2 AA is the target for the app and for the invitations it publishes. Known gaps are stated, not hidden.",
    href: "/accessibility",
    linkLabel: "Accessibility statement",
  },
];

export function TrustStrip() {
  return (
    <section id="trust" className="py-20 md:py-32 bg-background">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-3xl mx-auto mb-16">
          <p className="text-sm font-semibold uppercase tracking-wider text-primary mb-4">
            Trust &amp; compliance
          </p>
          <h2 className="text-3xl md:text-5xl font-bold text-foreground mb-6 text-balance">
            You&apos;re handing us your guest list. Here&apos;s what we do with
            it.
          </h2>
          <p className="text-lg text-muted-foreground text-pretty">
            Our policies follow{" "}
            <strong className="text-foreground">
              Indonesia&apos;s Personal Data Protection Law (UU No. 27/2022)
            </strong>{" "}
            and are structured along{" "}
            <strong className="text-foreground">GDPR</strong> lines — so the
            same disclosures apply wherever your guests are.
          </p>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {pillars.map((pillar) => (
            <Link
              key={pillar.href}
              href={pillar.href}
              className="group flex flex-col p-8 rounded-2xl bg-card border border-border hover:border-primary/50 hover:shadow-lg hover:shadow-primary/5 transition-all duration-300"
            >
              <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center mb-6 group-hover:bg-primary/20 transition-colors">
                <pillar.icon className="w-6 h-6 text-primary" />
              </div>
              <h3 className="text-lg font-semibold text-foreground mb-3 text-balance">
                {pillar.title}
              </h3>
              <p className="text-muted-foreground leading-relaxed mb-6 text-pretty">
                {pillar.description}
              </p>
              <span className="mt-auto inline-flex items-center gap-2 text-sm text-primary font-medium group-hover:gap-3 transition-all">
                {pillar.linkLabel}
                <ArrowRight className="w-4 h-4" />
              </span>
            </Link>
          ))}
        </div>

        <p className="text-center text-sm text-muted-foreground mt-12">
          Working toward{" "}
          <strong className="text-foreground">ISO/IEC 27001</strong> and{" "}
          <strong className="text-foreground">27701</strong> alignment — we are
          not certified yet, and we say so on the{" "}
          <Link href="/security#roadmap" className="text-primary underline underline-offset-2 hover:no-underline">
            security page
          </Link>
          .
        </p>
      </div>
    </section>
  );
}
