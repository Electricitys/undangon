import { Check } from "lucide-react";
import Link from "next/link";
import { Button } from "@repo/ui/components/ui/button";
import type { PublicPlan } from "@/components/pages/public/public-plans";
import { formatPrice, planIntervalLabel } from "@/components/constants";
import { CONTACT_EMAIL } from "@/components/pages/legal/legal-meta";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@repo/ui/components/ui/tabs";

/**
 * The two columns, keyed on `audience` rather than `kind`.
 *
 * They are different axes and this is the case that proves it: Profesional is
 * `kind: 'individual'` — one seat, bought on a personal space — but it belongs
 * beside the team tiers, because what it sells is a business rather than an
 * event. Grouping by `kind` would file a yearly subscription between two
 * one-time event tiers.
 */
const GROUPS = [
  {
    key: "event",
    label: "Event",
    title: "For your event",
    blurb: "Paid once, for the day itself. No subscription.",
    has: (audience: string) => audience === "customer",
  },
  {
    key: "business",
    label: "Business",
    title: "For your business",
    blurb: "Monthly or yearly, for people who make invitations for a living.",
    has: (audience: string) => audience !== "customer",
  },
] as const;

type PlanGroup = (typeof GROUPS)[number] & { plans: PublicPlan[] };

/** The fallback tier everyone already has: priced at zero *and* the default. */
const isFreeTier = (plan: PublicPlan) =>
  plan.priceCents === 0 && plan.isDefault;

/**
 * A tier whose price is a conversation rather than a number (Enterprise). Also
 * priced at zero, which is why `isDefault` is what tells the two apart.
 */
const isCustomTier = (plan: PublicPlan) =>
  plan.priceCents === 0 && !plan.isDefault;

/**
 * What a yearly term saves against paying monthly, derived rather than written
 * down — a hardcoded "save 17%" is a claim that outlives the next re-price.
 *
 * The two rows are paired by `name`: `plans` has no family column, and
 * `apps/api/src/seeds/plans.ts` keeps a tier's two terms on the same name for
 * exactly this. No pair, no claim — a renamed row costs the label, never a price.
 *
 * The *smallest* saving across the column, so the headline is true of every tier
 * behind it rather than only of the best one.
 */
const yearlySavingPercent = (
  yearly: PublicPlan[],
  monthly: PublicPlan[],
): number | null => {
  const savings = yearly.flatMap((year) => {
    const month = monthly.find((plan) => plan.name === year.name);
    if (!month || month.priceCents <= 0 || year.priceCents <= 0) return [];
    const annualised = month.priceCents * 12;
    if (year.priceCents >= annualised) return [];
    return [1 - year.priceCents / annualised];
  });
  if (savings.length === 0) return null;
  return Math.round(Math.min(...savings) * 100);
};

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
 *
 * **Every switch on this page is an uncontrolled `Tabs`, and that is deliberate.**
 * This is a server component; `@radix-ui/react-tabs` ships its own `"use client"`
 * banner, so a tab strip with a `defaultValue` and no handlers renders from the
 * server with nothing to hydrate. Holding the chosen term in React state instead
 * would drag the whole price list into the client bundle to move one label.
 */
export function Pricing({ plans }: { plans: PublicPlan[] }) {
  const grouped: PlanGroup[] = GROUPS.map((group) => ({
    ...group,
    plans: plans.filter((plan) => group.has(plan.audience)),
  })).filter((group) => group.plans.length > 0);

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
            confirmed by bank transfer — you request an upgrade in the app and
            we activate it once the payment lands.
          </p>
        </div>

        {grouped.length === 0 ? (
          <p className="text-center text-muted-foreground">
            Our plans are being updated. Please check back shortly.
          </p>
        ) : grouped.length === 1 ? (
          // A tab strip with one tab is a label pretending to be a control, and
          // the heading above it has nothing to tell apart. One group renders as
          // the bare grid it was before the switch existed.
          <TermsOrGrid group={grouped[0]!} />
        ) : (
          <Tabs defaultValue={grouped[0]!.key} className="gap-0">
            <TabsList className="mx-auto mb-12 h-11 rounded-full p-1">
              {/*
               * Mapped from `grouped`, not `GROUPS`. The panels are the filtered
               * list, so driving the triggers from the unfiltered one hands an
               * empty audience a tab with nothing behind it.
               */}
              {grouped.map((group) => (
                <TabsTrigger
                  key={group.key}
                  value={group.key}
                  className="rounded-full px-6"
                >
                  {group.label}
                </TabsTrigger>
              ))}
            </TabsList>

            {grouped.map((group) => (
              <TabsContent key={group.key} value={group.key}>
                <div className="mb-8 text-center">
                  <h3 className="text-2xl font-semibold text-foreground">
                    {group.title}
                  </h3>
                  <p className="text-muted-foreground mt-2 text-sm">
                    {group.blurb}
                  </p>
                </div>
                <TermsOrGrid group={group} />
              </TabsContent>
            ))}
          </Tabs>
        )}

        <p className="text-center text-xs text-muted-foreground mt-10">
          Prices in IDR. Upgrades are activated manually after a bank transfer
          is confirmed — see the{" "}
          <Link
            href="/refund-policy"
            className="underline hover:text-foreground"
          >
            refund policy
          </Link>{" "}
          for how cancellations work.
        </p>
      </div>
    </section>
  );
}

/**
 * A group's plans: one grid, or a monthly/yearly switch over two.
 *
 * The switch appears only where there is a choice to make. `free` and `one_time`
 * are not *terms* — nothing on the event side recurs at all — so the Event group
 * renders exactly as it did before monthly plans existed, and a business group
 * whose monthly rows were deactivated quietly loses the control rather than
 * offering an empty column.
 */
function TermsOrGrid({ group }: { group: PlanGroup }) {
  const yearly = group.plans.filter(
    (plan) => plan.interval === "yearly" && !isCustomTier(plan),
  );
  const monthly = group.plans.filter(
    (plan) => plan.interval === "monthly" && !isCustomTier(plan),
  );
  /*
   * A custom tier is priced by conversation, so it belongs to no term — it is
   * appended to *both* columns. Without this, Enterprise would vanish the moment
   * a visitor switched to Monthly, which reads as "not available monthly" about
   * the one tier whose terms are whatever was agreed.
   */
  const custom = group.plans.filter(isCustomTier);

  if (yearly.length === 0 || monthly.length === 0) {
    // Nothing to choose between: render the group in the order the API sorted it.
    return <PlanGrid plans={group.plans} />;
  }

  const saving = yearlySavingPercent(yearly, monthly);

  return (
    <Tabs defaultValue="yearly" className="gap-0">
      <TabsList className="mx-auto mb-4">
        <TabsTrigger value="yearly" className="px-4">
          Yearly
          {saving != null && (
            <span className="text-primary font-semibold">save {saving}%</span>
          )}
        </TabsTrigger>
        <TabsTrigger value="monthly" className="px-4">
          Monthly
        </TabsTrigger>
      </TabsList>
      <TabsContent value="yearly">
        <PlanGrid plans={[...yearly, ...custom]} />
      </TabsContent>
      <TabsContent value="monthly">
        <PlanGrid plans={[...monthly, ...custom]} />
      </TabsContent>
    </Tabs>
  );
}

function PlanGrid({ plans }: { plans: PublicPlan[] }) {
  return (
    /*
     * `pt-6` is clearance rather than decoration. The popular card lifts on
     * `md:scale-105` and hangs its badge at `-top-4`; inside a tab panel both of
     * those crop against the top edge without it. `items-stretch` plus the card's
     * own `h-full` is what keeps the CTAs on one line across unequal bullet lists.
     */
    <div
      className={`grid items-stretch gap-8 pt-6 ${
        plans.length >= 3
          ? "md:grid-cols-3"
          : "md:grid-cols-2 max-w-3xl mx-auto"
      }`}
    >
      {plans.map((plan) => (
        <PlanCard key={plan.id} plan={plan} />
      ))}
    </div>
  );
}

function PlanCard({ plan }: { plan: PublicPlan }) {
  const popular = Boolean(plan.badge);
  // `isDefault` is what separates the free tier from Enterprise: both are priced
  // at zero, but one is the fallback everyone already has and the other is a
  // number nobody has agreed yet.
  const isFree = isFreeTier(plan);
  const isCustom = isCustomTier(plan);
  const isTeam = plan.kind === "team";

  /*
   * Where the button goes.
   *
   * This used to be `/billing?plan=<slug>` for everything paid, which was two
   * bugs at once: `/billing` never read `?plan=` (only `UpgradeFlow`, at
   * `/billing/upgrade`, does), and a team plan cannot be bought there at all —
   * that flow subscribes the *active* space, which is a personal one for anybody
   * arriving from this page. A shared team is bought by creating it.
   *
   * Note this only works for a signed-in visitor: both targets sit under
   * `app/(auth)/`, so a logged-out click bounces to login and loses the query.
   * Carrying intent through the auth round-trip is a separate change.
   */
  const href = isCustom
    ? `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(`${plan.name} plan`)}`
    : isFree
      ? "/register"
      : isTeam
        ? "/teams"
        : `/billing/upgrade?plan=${plan.slug}`;

  const label = isCustom
    ? "Contact us"
    : isFree
      ? "Get started"
      : isTeam
        ? "Create a team"
        : "Request upgrade";

  /*
   * What the term actually means, spelled out.
   *
   * `planIntervalLabel` renders "per month" beside the price, and on any other
   * SaaS that would imply a card being charged on a schedule. Nothing here
   * recurs: every term is a bank transfer an operator confirms by hand, and a
   * term that is not paid again simply lapses through lazy expiry. Saying so is
   * the project rule about public pages — "per month" on its own promises a
   * control that does not exist. → `docs/business/monetization.md` §7.
   *
   * Only the two subscription terms get a note. The one-time tiers already carry
   * "Aktif 1 tahun sejak pembayaran dikonfirmasi" as a seeded bullet, and
   * repeating it here would say the same thing twice in two languages.
   */
  const termNote =
    isFree || isCustom
      ? null
      : plan.interval === "monthly"
        ? "Confirmed by transfer each month. It does not renew on its own."
        : plan.interval === "yearly"
          ? "One transfer a year. Nothing renews automatically."
          : null;

  return (
    <div
      className={`relative flex h-full flex-col p-8 rounded-2xl border ${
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
          popular ? "text-primary-foreground/80" : "text-muted-foreground"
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
          {isFree
            ? "Free"
            : isCustom
              ? "Custom"
              : formatPrice(plan.priceCents, plan.currency)}
        </span>
        <span
          className={`text-sm ml-2 ${
            popular ? "text-primary-foreground/80" : "text-muted-foreground"
          }`}
        >
          {isCustom ? "let's talk" : planIntervalLabel(plan.interval)}
        </span>
        {termNote && (
          <p
            className={`mt-2 text-xs ${
              popular ? "text-primary-foreground/70" : "text-muted-foreground"
            }`}
          >
            {termNote}
          </p>
        )}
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
                popular ? "text-primary-foreground/90" : "text-muted-foreground"
              }`}
            >
              {feature}
            </span>
          </li>
        ))}
      </ul>

      {/* `mt-auto` is what lines the CTAs up when one tier has more bullets. */}
      <Button
        asChild
        className={`mt-auto w-full rounded-full py-6 ${
          popular
            ? "bg-primary-foreground text-primary hover:bg-primary-foreground/90"
            : "bg-primary text-primary-foreground hover:bg-primary/90"
        }`}
      >
        <Link href={href}>{label}</Link>
      </Button>
    </div>
  );
}
