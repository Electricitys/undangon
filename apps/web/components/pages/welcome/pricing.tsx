import { Check } from "lucide-react";
import Link from "next/link";
import { Button } from "@repo/ui/components/ui/button";
import type { PublicPlan } from "@/components/pages/public/public-plans";
import { formatPrice, planIntervalLabel } from "@/components/constants";

/**
 * The pricing table, rendered from the `plans` collection.
 *
 * This used to be a hardcoded array, and the copy in it promised custom
 * domains, RSVP, a guestbook and 14-day hosting — none of which existed. That is
 * the failure the project rule about public pages is meant to prevent, so the
 * bullets now come from `plans.marketingFeatures`, which an operator edits
 * beside the `features` that the code actually enforces. The two are separate
 * columns on purpose; keeping them honest is a review discipline, but at least
 * they now live next to each other.
 *
 * RSVP has since shipped, and the seeded bullets say so — but note *which* tier
 * says what. The free tier's bullet is "kirim undangan personal via WhatsApp",
 * not "RSVP", because a free plan has `maxGuests: 0`: no saved list, no codes,
 * nothing to reply to. Writing "RSVP" there would re-create the exact defect
 * this comment is about.
 *
 * Payment is manual — there is no gateway — so every CTA leads into the app,
 * where `/billing` explains the transfer. Claiming an instant checkout here
 * would be the same class of lie in a new place.
 */
export function Pricing({ plans }: { plans: PublicPlan[] }) {
  return (
    <section id="pricing" className="py-20 md:py-32 bg-background">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="text-center max-w-3xl mx-auto mb-16">
          <div className="inline-flex items-center gap-2 mb-4">
            <span className="w-1.5 h-1.5 rounded-full bg-primary"></span>
            <span className="text-sm uppercase tracking-wider text-muted-foreground font-medium">
              Pricing
            </span>
          </div>
          <h2 className="text-3xl md:text-5xl font-bold text-foreground mb-6 text-balance">
            Simple, transparent pricing
          </h2>
          <p className="text-lg text-muted-foreground text-pretty">
            Start free and publish a real invitation today. Paid plans are
            confirmed by bank transfer — you request an upgrade in the app and we
            activate it once the payment lands.
          </p>
        </div>

        {plans.length === 0 ? (
          <p className="text-center text-muted-foreground">
            Our plans are being updated. Please check back shortly.
          </p>
        ) : (
          <div
            className={`grid gap-8 ${
              plans.length >= 3 ? "md:grid-cols-3" : "md:grid-cols-2 max-w-3xl mx-auto"
            }`}
          >
            {plans.map((plan) => {
              const popular = Boolean(plan.badge);
              const isFree = plan.priceCents === 0;

              return (
                <div
                  key={plan.id}
                  className={`relative p-8 rounded-2xl border ${
                    popular
                      ? "bg-primary text-primary-foreground border-primary shadow-2xl shadow-primary/25 md:scale-105"
                      : "bg-card border-border"
                  }`}
                >
                  {popular && (
                    <div className="absolute -top-4 left-1/2 -translate-x-1/2">
                      <span className="bg-accent text-foreground text-sm font-medium px-4 py-1 rounded-full whitespace-nowrap">
                        {plan.badge}
                      </span>
                    </div>
                  )}

                  <h3
                    className={`text-xl font-semibold mb-2 ${
                      popular ? "text-primary-foreground" : "text-foreground"
                    }`}
                  >
                    {plan.name}
                  </h3>
                  <p
                    className={`text-sm mb-6 ${
                      popular
                        ? "text-primary-foreground/80"
                        : "text-muted-foreground"
                    }`}
                  >
                    {plan.tagline || plan.description}
                  </p>

                  <div className="mb-8">
                    <span
                      className={`text-4xl md:text-5xl font-bold ${
                        popular ? "text-primary-foreground" : "text-foreground"
                      }`}
                    >
                      {isFree ? "Free" : formatPrice(plan.priceCents, plan.currency)}
                    </span>
                    <span
                      className={`text-sm ml-2 ${
                        popular
                          ? "text-primary-foreground/80"
                          : "text-muted-foreground"
                      }`}
                    >
                      {planIntervalLabel(plan.interval)}
                    </span>
                  </div>

                  <ul className="space-y-4 mb-8">
                    {plan.marketingFeatures.map((feature) => (
                      <li key={feature} className="flex items-start gap-3">
                        <Check
                          className={`w-5 h-5 shrink-0 mt-0.5 ${
                            popular ? "text-primary-foreground" : "text-primary"
                          }`}
                        />
                        <span
                          className={`text-sm ${
                            popular
                              ? "text-primary-foreground/90"
                              : "text-muted-foreground"
                          }`}
                        >
                          {feature}
                        </span>
                      </li>
                    ))}
                  </ul>

                  <Button
                    asChild
                    className={`w-full rounded-full py-6 ${
                      popular
                        ? "bg-primary-foreground text-primary hover:bg-primary-foreground/90"
                        : "bg-primary text-primary-foreground hover:bg-primary/90"
                    }`}
                  >
                    {/* Free needs an account; paid needs the billing page, which
                        is where the transfer instructions live. */}
                    <Link href={isFree ? "/register" : `/billing?plan=${plan.slug}`}>
                      {isFree ? "Get started" : "Request upgrade"}
                    </Link>
                  </Button>
                </div>
              );
            })}
          </div>
        )}

        <p className="text-center text-xs text-muted-foreground mt-10">
          Prices in IDR. Upgrades are activated manually after a bank transfer is
          confirmed — see the{" "}
          <Link href="/refund-policy" className="underline hover:text-foreground">
            refund policy
          </Link>{" "}
          for how cancellations work.
        </p>
      </div>
    </section>
  );
}
