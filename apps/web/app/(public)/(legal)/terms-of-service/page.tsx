import Link from "next/link";
import {
  LegalPageShell,
  legalMetadata,
} from "@/components/pages/legal/legal-page-shell";
import {
  CONTACT_EMAIL,
  LEGAL_ADDRESS,
  LEGAL_ENTITY,
} from "@/components/pages/legal/legal-meta";

export const metadata = legalMetadata("terms-of-service");

export default function TermsOfServicePage() {
  return (
    <LegalPageShell
      slug="terms-of-service"
      intro={
        <>
          <p>
            These terms are the agreement between you and {LEGAL_ENTITY},{" "}
            {LEGAL_ADDRESS} (&ldquo;Undangon&rdquo;, &ldquo;we&rdquo;) for use
            of the Undangon service. By creating an account or using the
            service, you accept them.
          </p>
          <p>
            Read them together with the{" "}
            <Link href="/privacy-policy">Privacy Policy</Link>, the{" "}
            <Link href="/acceptable-use">Acceptable Use Policy</Link> and the{" "}
            <Link href="/refund-policy">Refund &amp; Cancellation Policy</Link>,
            which form part of this agreement.
          </p>
        </>
      }
      sections={[
        {
          id: "eligibility",
          heading: "Who may use Undangon",
          body: (
            <>
              <p>
                You must be at least 18, or old enough to enter a binding
                contract where you live with your guardian&apos;s consent. If
                you accept these terms for an organisation, you confirm you are
                authorised to bind it, and &ldquo;you&rdquo; means that
                organisation.
              </p>
              <p>
                You are responsible for everything done under your account,
                including by anyone you invite into a team space. Keep your
                password and any API keys to yourself, and tell us promptly if
                you think they have been compromised.
              </p>
              <p>
                A space can also be shared with a <strong>join link</strong>. Anyone
                holding that link can ask to join, but nobody is added until the
                space owner approves them — so a link that gets forwarded does not
                by itself give anyone access. Owners can replace the link at any
                time, which immediately stops the old one working.
              </p>
            </>
          ),
        },
        {
          id: "the-service",
          heading: "What the service is",
          body: (
            <>
              <p>
                Undangon lets you design digital invitations in a browser-based
                editor, start from templates published by designers, and publish
                the result to a public link. Designers can build and publish
                templates for others to use.
              </p>
              <p>
                We improve the product continuously, which means features change.
                We will not remove a feature you are actively relying on without
                reasonable notice, and we will not make a paid plan materially
                worse mid-term without offering you a way out.
              </p>
            </>
          ),
        },
        {
          id: "your-content",
          heading: "Your content stays yours",
          body: (
            <>
              <p>
                You keep all rights in the invitations, templates, text, images
                and audio you upload or create (&ldquo;your content&rdquo;). We
                claim no ownership of it.
              </p>
              <p>
                So that we can actually run the service, you grant us a{" "}
                <strong>
                  worldwide, non-exclusive, royalty-free licence to host, store,
                  reproduce, adapt for display, and — where you publish it —
                  publicly transmit your content
                </strong>
                . The licence exists only to operate, secure and back up the
                service, it lasts only as long as you keep the content on
                Undangon, and it ends when you delete the content, subject to
                backup cycles described in the Privacy Policy.
              </p>
              <p>You confirm that, for everything you upload:</p>
              <ul>
                <li>you own it or have permission to use it; and</li>
                <li>
                  where it shows or names other people, you have their agreement
                  to publish it.
                </li>
              </ul>
              <p>
                We will not use your content to advertise Undangon without
                asking you first.
              </p>
            </>
          ),
        },
        {
          id: "templates",
          heading: "Templates, designers, and what a copy means",
          body: (
            <>
              <p>
                When you start an invitation from a template, the template&apos;s
                design is <strong>copied</strong> into your invitation. It is an
                independent snapshot: later changes by the designer do not reach
                your invitation, and your edits do not reach theirs.
              </p>
              <p>
                Starting from a template gives you a licence to use that design{" "}
                <strong>in your own invitations</strong>. It does not let you
                republish the design as your own template, resell it, or
                redistribute it outside Undangon. This is true whether the
                template was free, unlocked by your plan, or bought outright —
                buying one licenses it to your space, it does not assign the
                design to you, and the designer keeps the rights in it.
              </p>
              <p>
                A licence lasts as long as your account does and does not expire
                with a plan: an invitation you published using a template stays
                published, and a template you bought stays usable even after the
                plan you bought it under has lapsed.
              </p>
              <p>
                Designers who publish templates confirm they hold the rights in
                what they publish — including any fonts, photographs and
                illustrations inside it — and grant Undangon the licence needed
                to display the template in the catalog and copy it into
                customers&apos; invitations.
              </p>
            </>
          ),
        },
        {
          id: "acceptable-use",
          heading: "Acceptable use",
          body: (
            <>
              <p>
                The <Link href="/acceptable-use">Acceptable Use Policy</Link>{" "}
                sets out what you may not publish or do. Breaching it is a
                breach of these terms, and we may remove content or suspend an
                account under the process described there.
              </p>
            </>
          ),
        },
        {
          id: "plans-and-payment",
          heading: "Plans, payment and taxes",
          body: (
            <>
              <p>
                A free plan is available, and paid plans are listed on the{" "}
                <Link href="/pricing">pricing page</Link> with the limits and
                features each one includes. What a plan permits is enforced by
                the service itself — invitation and template counts, asset
                storage, members per shared space, and whether published pages
                carry the Undangon badge.
              </p>
              <p>
                <strong>
                  There is no automated checkout and no card on file.
                </strong>{" "}
                You request an upgrade from your billing page, we give you an
                order number, you transfer the amount by bank, and we activate
                the plan once we have confirmed the payment. Because of this,
                activation is not instant — it depends on a person seeing your
                transfer.
              </p>
              <p>
                <strong>Nothing renews automatically.</strong> A paid period has
                a stated end date; when it passes, the space returns to the free
                plan unless you request and pay for another period. We never
                take a payment you have not initiated.
              </p>
              <p>
                <strong>Seats.</strong> A shared space includes a number of members
                on its plan, and the owner can buy more at a per-seat price shown
                before purchase. Extra seats belong to the plan they were added to:
                they last as long as it does, they are not billed again when you
                renew, and they are not refunded pro-rata if you remove someone.
                Only the owner of a space can buy seats, and a personal space is
                always one seat.
              </p>
              <p>
                <strong>If a paid plan ends while your space has more members than
                its free allowance, nobody is removed.</strong> For{" "}
                <strong>14 days</strong> everything continues as normal. After that,
                members beyond the seat count keep full read access to the space and
                everything in it, but can no longer create or change anything. The
                space owner is never restricted. Buying seats or restoring the plan
                returns everyone to normal immediately — nothing has to be set up
                again.
              </p>
              <p>
                <strong>Templates from designers</strong> are sold on the same
                terms: you request the purchase, transfer the amount, and the
                template unlocks once we confirm the payment. Some templates are
                instead included with a paid plan, which is stated on the listing
                before you buy anything. The{" "}
                <Link href="/refund-policy">
                  Refund &amp; Cancellation Policy
                </Link>{" "}
                applies to both.
              </p>

              <p>
                Prices are shown in Indonesian rupiah. Where Indonesian VAT
                (PPN) applies it is stated with the price. You are responsible
                for any other tax that applies to you.
              </p>
            </>
          ),
        },
        {
          id: "availability",
          heading: "Availability",
          body: (
            <>
              <p>
                We work to keep Undangon available and fast, but we do not
                promise uninterrupted service on the free plan. Planned
                maintenance is announced in advance where we can. A formal
                uptime commitment will accompany paid plans when they launch.
              </p>
              <p>
                Published invitations are served from the same infrastructure as
                the app; an outage affects both. Nothing in this section limits
                our obligations under the{" "}
                <Link href="/dpa">Data Processing Agreement</Link>.
              </p>
            </>
          ),
        },
        {
          id: "suspension",
          heading: "Suspension and termination",
          body: (
            <>
              <p>
                You can close your account at any time from account settings.
                Deleting it deletes your invitations, templates and uploads on
                the schedule in the Privacy Policy.
              </p>
              <p>
                We may suspend or close an account that breaches these terms or
                the Acceptable Use Policy, that we are legally required to act
                on, or that puts the service or other users at risk. Except
                where a breach is severe or unlawful, we will tell you what the
                problem is and give you a chance to fix it first. If we close
                your account without cause, we will give you notice and a
                reasonable opportunity to export your content.
              </p>
            </>
          ),
        },
        {
          id: "warranties",
          heading: "Warranties and liability",
          body: (
            <>
              <p>
                The service is provided <strong>as is</strong>. To the extent
                the law allows, we exclude implied warranties of
                merchantability, fitness for a particular purpose and
                non-infringement.
              </p>
              <p>
                Neither side is liable for indirect or consequential loss, or
                for loss of profit, revenue or goodwill. Our total liability to
                you in any 12-month period is limited to the greater of the
                amount you paid us in that period and IDR 1,000,000.
              </p>
              <p>
                Nothing here limits liability that cannot be limited by law —
                including for death or personal injury caused by negligence, for
                fraud, or for a party&apos;s wilful misconduct. Consumer rights
                you have under Indonesian consumer protection law are not
                affected.
              </p>
            </>
          ),
        },
        {
          id: "changes",
          heading: "Changes to these terms",
          body: (
            <>
              <p>
                We may update these terms. For a material change we will give{" "}
                <strong>30 days&apos; notice</strong> by email or in the app.
                Continuing to use Undangon after the change takes effect means
                you accept it; if you do not, close your account before then and
                we will refund any prepaid, unused fees.
              </p>
            </>
          ),
        },
        {
          id: "law",
          heading: "Governing law and disputes",
          body: (
            <>
              <p>
                These terms are governed by the law of the Republic of
                Indonesia. Disputes go to the courts of Indonesia, without
                affecting any right you have as a consumer to bring a claim in
                the courts of your own country.
              </p>
              <p>
                Talk to us first — write to{" "}
                <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>. Most
                things are faster to fix by email than by lawyer.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}
