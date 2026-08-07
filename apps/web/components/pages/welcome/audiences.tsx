import Link from "next/link";
import { ArrowRight, Building2, Heart, Palette } from "lucide-react";

/**
 * Three doors into the same product. A visitor should be able to find
 * themselves in one of these within a couple of seconds — the previous landing
 * page described the business model before it described who it was for.
 */
const audiences = [
  {
    icon: Heart,
    label: "Planning one event",
    title: "Couples & hosts",
    description:
      "You have one invitation to get right. Pick a template you love, fill in the names, the date and the venue, and share the link — usually in an evening.",
    points: [
      "No design skill needed — the content form does the work",
      "Preview on your phone before anyone else sees it",
      "Change a detail after sending; the link stays the same",
    ],
    cta: { label: "Browse templates", href: "/catalog" },
  },
  {
    icon: Palette,
    label: "Supplying the taste",
    title: "Designers",
    description:
      "You make the designs other people start from. Build in the full editor, declare exactly which fields your customer fills, and publish to the catalog.",
    points: [
      "The same editor the platform is built on — no export step",
      "Content fields let you control what customers can change",
      "Your template is copied, never live-linked, so edits can't break someone's live page",
    ],
    cta: { label: "How designing works", href: "/welcome#designers" },
  },
  {
    icon: Building2,
    label: "Running many events",
    title: "Organisers & teams",
    description:
      "Weddings back to back, corporate events, a studio handling clients. Team spaces keep each event's invitations, assets and drafts separate but shared with the right people.",
    points: [
      "Shared team space with a per-space asset library",
      "Switch spaces without switching accounts",
      "Drafts and version history on every document",
    ],
    cta: { label: "See pricing", href: "/pricing" },
  },
];

export function Audiences() {
  return (
    <section id="who-its-for" className="py-20 md:py-32 bg-accent">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-3xl mx-auto mb-16">
          <h2 className="text-3xl md:text-5xl font-bold text-foreground mb-6 text-balance">
            Three ways people use Undangon
          </h2>
          <p className="text-lg text-muted-foreground text-pretty">
            One platform, but the path through it is different depending on why
            you came.
          </p>
        </div>

        <div className="grid md:grid-cols-3 gap-6 lg:gap-8">
          {audiences.map((audience) => (
            <div
              key={audience.title}
              className="flex flex-col p-8 rounded-2xl bg-card border border-border hover:border-primary/50 hover:shadow-lg hover:shadow-primary/5 transition-all duration-300"
            >
              <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center mb-6">
                <audience.icon className="w-6 h-6 text-primary" />
              </div>

              <p className="text-xs font-semibold uppercase tracking-wider text-primary mb-2">
                {audience.label}
              </p>
              <h3 className="text-2xl font-semibold text-foreground mb-3">
                {audience.title}
              </h3>
              <p className="text-muted-foreground leading-relaxed mb-6 text-pretty">
                {audience.description}
              </p>

              <ul className="space-y-3 mb-8 text-sm text-muted-foreground">
                {audience.points.map((point) => (
                  <li key={point} className="flex gap-3">
                    <span
                      aria-hidden="true"
                      className="mt-2 w-1.5 h-1.5 rounded-full bg-primary shrink-0"
                    />
                    <span className="text-pretty">{point}</span>
                  </li>
                ))}
              </ul>

              <Link
                href={audience.cta.href}
                className="mt-auto inline-flex items-center gap-2 text-primary font-medium hover:gap-3 transition-all"
              >
                {audience.cta.label}
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
