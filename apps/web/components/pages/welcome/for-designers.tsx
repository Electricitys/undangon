import Link from "next/link";
import { Button } from "@repo/ui/components/ui/button";
import { ArrowRight } from "lucide-react";

/**
 * The supply-side pitch. The rest of the page speaks to people making one
 * invitation; without this section a designer has no reason to believe the
 * platform is built for them too.
 *
 * Note the honesty of step 4 — the marketplace is not built yet, and saying so
 * here is cheaper than a designer discovering it after building five templates.
 */
const steps = [
  {
    number: "01",
    title: "Design in the real editor",
    description:
      "Not a stripped-down authoring mode — the same editor, with layers, custom blocks, fonts, the cover screen and audio. What you build is what publishes.",
  },
  {
    number: "02",
    title: "Declare the content fields",
    description:
      "Decide exactly what your customer can change: bride's name, event date, venue photo. Everything else stays as you designed it. This is the contract between your taste and their details.",
  },
  {
    number: "03",
    title: "Publish to the catalog",
    description:
      "Set the template public and pick its occasion. It appears in the catalog for customers to start from. Unlisted works too, if you'd rather share a link privately with a client.",
  },
  {
    number: "04",
    title: "Earn from your work",
    description:
      "Paid templates with revenue sharing are the plan, and they are not live yet. Templates published today are free ones — you're building an audience, not an income, until that ships.",
    upcoming: true,
  },
];

export function ForDesigners() {
  return (
    <section id="designers" className="py-20 md:py-32 bg-background">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid lg:grid-cols-2 gap-12 lg:gap-20 items-start">
          <div className="lg:sticky lg:top-24">
            <p className="text-sm font-semibold uppercase tracking-wider text-primary mb-4">
              For designers
            </p>
            <h2 className="text-3xl md:text-5xl font-bold text-foreground mb-6 text-balance">
              Your taste is the supply side
            </h2>
            <p className="text-lg text-muted-foreground leading-relaxed mb-6 text-pretty">
              Undangon has an editor and infrastructure. What it does not have,
              and cannot manufacture, is design sense. That is what designers
              bring — and the platform is built so your work stays yours.
            </p>
            <p className="text-muted-foreground leading-relaxed mb-8 text-pretty">
              A customer starting from your template gets a{" "}
              <strong className="text-foreground">copy</strong>, not a live
              link. They cannot break your original, and you cannot accidentally
              change an invitation someone already sent.
            </p>
            <div className="flex flex-col sm:flex-row gap-4">
              <Button asChild size="lg">
                <Link href="/register">
                  Start designing
                  <ArrowRight className="w-5 h-5 ml-2" />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <Link href="/catalog">See what&apos;s published</Link>
              </Button>
            </div>
          </div>

          <ol className="space-y-6">
            {steps.map((step) => (
              <li
                key={step.number}
                className="p-8 rounded-2xl bg-card border border-border"
              >
                <div className="flex items-center gap-4 mb-3">
                  <span className="text-sm font-mono text-muted-foreground/60 tabular-nums">
                    {step.number}
                  </span>
                  <h3 className="text-xl font-semibold text-foreground">
                    {step.title}
                  </h3>
                  {step.upcoming && (
                    <span className="ml-auto text-xs font-medium uppercase tracking-wider px-2.5 py-1 rounded-full bg-accent text-muted-foreground shrink-0">
                      Coming
                    </span>
                  )}
                </div>
                <p className="text-muted-foreground leading-relaxed text-pretty">
                  {step.description}
                </p>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
