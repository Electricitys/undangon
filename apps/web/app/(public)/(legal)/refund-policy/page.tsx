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
              Undangon has no automated checkout and stores no card details.
            </strong>{" "}
            Paid plans are bought by bank transfer: you request an upgrade in the
            app, we give you an order number, and we activate the plan once we
            have confirmed your payment. Every charge is one you initiated, and
            nothing renews on its own.
          </p>
          <p>
            It covers two things, both available now: a <strong>paid plan</strong>,
            and a <strong>one-off template purchase</strong> from a designer. They
            are treated differently, because one is a service you keep using and
            the other is a design you receive as soon as the payment clears.
          </p>
        </>
      }
      sections={[
        {
          id: "subscriptions",
          heading: "Paid plans",
          body: (
            <>
              <h3>How a plan is paid for</h3>
              <p>
                A plan is paid for in advance, once, for a stated period. You
                request the upgrade from your billing page, transfer the amount
                quoting the order number we give you, and the plan is activated
                after we confirm the transfer — usually within one business day.
                The order and its status stay visible on your billing page
                throughout.
              </p>

              <h3>Ending a plan</h3>
              <p>
                <strong>
                  There is nothing to cancel, because nothing renews.
                </strong>{" "}
                A paid period ends on the date shown on your billing page, and
                the space returns to the free plan unless you buy another period.
                We hold no payment method and cannot charge you again without you
                starting a new order.
              </p>
              <p>
                An order you have <strong>not yet paid</strong> can be withdrawn
                yourself, from the upgrade screen or your billing page — nothing
                to email us about. Once we have confirmed a payment it becomes a
                refund question instead, and the windows below apply.
              </p>
              <p>
                If you want to stop a paid period <em>early</em>, email us — see
                below.
              </p>
              <p>
                <strong>Your invitations do not disappear</strong> when a plan
                ends. Pages published while you were on a paid plan stay
                published. What changes is what the free plan permits: the
                Undangon badge returns to published pages, and you cannot create
                new invitations, templates, members or uploads beyond the free
                limits until you are back under them. Nothing already created is
                deleted.
              </p>

              <h3>Refunds</h3>
              <ul>
                <li>
                  <strong>14-day first purchase.</strong> A full refund on your
                  first payment for a plan if you ask within 14 days, for any
                  reason.
                </li>
                <li>
                  <strong>Later periods.</strong> A full refund within 7 days of
                  paying for a new period if you had not used the paid features
                  in it.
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
                <li>
                  <strong>Payment we could not match.</strong> If you transferred
                  money and we never activated a plan, that is a full refund with
                  no time limit — tell us and we will trace it.
                </li>
                <li>
                  <strong>Seats.</strong> Extra seats follow the same windows as the
                  plan they were added to. They are{" "}
                  <strong>not pro-rated</strong>: removing a member part-way through
                  a period does not refund that seat, and the seat stays available
                  for someone else until the period ends.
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
                A paid template unlocks as soon as we confirm your transfer.
                From then on you can copy it into an invitation, where it becomes
                yours to edit. Because the design is delivered complete, template
                purchases are <strong>not generally refundable</strong> once you
                have copied one into an invitation.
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
                <em>
                  Payouts are arranged by hand rather than transferred
                  automatically. A designer&apos;s earnings page shows each sale
                  and the share owed on it.
                </em>
              </p>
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
                  Approved refunds are transferred back to the account the
                  payment came from, within 14 days. We may ask you to confirm
                  those account details — we do not store them. How quickly it
                  then appears depends on your bank, not on us.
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
