import Link from "next/link";
import {
  LegalPageShell,
  legalMetadata,
} from "@/components/pages/legal/legal-page-shell";
import { CONTACT_EMAIL } from "@/components/pages/legal/legal-meta";

export const metadata = legalMetadata("refund-policy");

export default function RefundPolicyPage() {
  return (
    <LegalPageShell
      slug="refund-policy"
      intro={
        <>
          <p>
            <strong>
              Undangon does not currently charge for anything.
            </strong>{" "}
            The free plan is the whole product today. This policy is published
            in advance so that the terms are known before the first payment is
            ever taken, and it takes effect for a given purchase at the moment
            that purchase is made.
          </p>
          <p>
            It covers two different things that will be sold: a{" "}
            <strong>subscription</strong> to a paid plan, and a{" "}
            <strong>one-off template purchase</strong> from a designer. They are
            treated differently, because one is a service you keep using and the
            other is a file you receive immediately.
          </p>
        </>
      }
      sections={[
        {
          id: "subscriptions",
          heading: "Subscriptions",
          body: (
            <>
              <h3>Billing</h3>
              <p>
                Subscriptions are charged in advance for the period you choose,
                and renew automatically at the end of it until cancelled. We
                will email you before a renewal charge on any yearly plan.
              </p>

              <h3>Cancelling</h3>
              <p>
                Cancel at any time from billing settings. Cancellation stops the
                next renewal; it does not end the period you have already paid
                for. You keep paid features until that period ends, then the
                account moves to the free plan.
              </p>
              <p>
                <strong>Your invitations do not disappear.</strong> Pages
                published while you were on a paid plan stay published. Features
                exclusive to the paid plan stop being editable.
              </p>

              <h3>Refunds</h3>
              <ul>
                <li>
                  <strong>14-day first purchase.</strong> A full refund on your
                  first subscription payment if you ask within 14 days, for any
                  reason.
                </li>
                <li>
                  <strong>Renewals.</strong> A full refund within 7 days of a
                  renewal charge if you had not used the paid features in the
                  new period.
                </li>
                <li>
                  <strong>Mid-term.</strong> Outside those windows, we do not
                  refund the unused part of a period as a matter of course — but
                  ask, and if something went wrong on our side we will make it
                  right.
                </li>
                <li>
                  <strong>Service failure.</strong> If a prolonged outage or a
                  defect stopped you using what you paid for, a pro-rata refund
                  or credit is available regardless of the windows above.
                </li>
              </ul>
            </>
          ),
        },
        {
          id: "templates",
          heading: "Template purchases",
          body: (
            <>
              <p>
                A paid template is delivered instantly: the design is copied
                into your invitation the moment you buy it, and it is yours to
                edit from then on. Because delivery is immediate and complete,
                template purchases are{" "}
                <strong>not generally refundable</strong> once the copy has been
                made.
              </p>
              <p>We refund a template purchase when:</p>
              <ul>
                <li>
                  it is materially different from what its preview showed;
                </li>
                <li>
                  it is broken in a way we cannot fix — it will not render or
                  publish;
                </li>
                <li>
                  it turns out to infringe someone else&apos;s rights and we
                  remove it; or
                </li>
                <li>
                  you were charged twice, or charged for a purchase you did not
                  make.
                </li>
              </ul>
              <p>
                Request one within <strong>14 days</strong> of purchase. If the
                template was never opened or copied into an invitation, we will
                refund it within that window without needing a reason.
              </p>
              <p>
                &ldquo;I changed my mind about the design&rdquo; is not, by
                itself, grounds for a refund — the preview is there to be
                checked first. But tell us anyway; a designer would usually
                rather fix the design than lose the sale.
              </p>
            </>
          ),
        },
        {
          id: "designers",
          heading: "How refunds affect designers",
          body: (
            <>
              <p>
                When a template purchase is refunded, the designer&apos;s share
                of that sale is reversed from their next payout. Designers can
                see reversals in their earnings history with the reason attached.
              </p>
              <p>
                Where a refund is caused by something Undangon got wrong — a
                billing error, a platform defect — we absorb it and the designer
                keeps their share.
              </p>
            </>
          ),
        },
        {
          id: "how-to-ask",
          heading: "How to request a refund",
          body: (
            <>
              <p>
                Email <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>{" "}
                from the address on the account, with the invoice number or the
                date and amount of the charge, and a sentence on what went
                wrong.
              </p>
              <ul>
                <li>We respond within 3 business days.</li>
                <li>
                  Approved refunds are issued to the original payment method
                  within 14 days. How quickly it appears then depends on your
                  bank or card issuer, not on us.
                </li>
                <li>
                  Refunds are made in the currency of the original charge. We do
                  not cover exchange-rate movement between the charge and the
                  refund.
                </li>
              </ul>
            </>
          ),
        },
        {
          id: "consumer-rights",
          heading: "Your statutory rights",
          body: (
            <>
              <p>
                Nothing in this policy reduces the rights you have under
                Indonesian consumer protection law (UU No. 8/1999), or under the
                consumer law of your own country if you are outside Indonesia —
                including any statutory right of withdrawal from a distance
                contract. Where a statutory right gives you more than this
                policy does, the statutory right applies.
              </p>
              <p>
                This policy sits under the{" "}
                <Link href="/terms-of-service">Terms of Service</Link>; if a
                dispute cannot be resolved by email, the process there applies.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}
