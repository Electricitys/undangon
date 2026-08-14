import Link from "next/link";
import {
  LegalPageShell,
  legalMetadata,
} from "@/components/pages/legal/legal-page-shell";
import { LegalTable } from "@/components/pages/legal/legal-article";
import {
  HOSTING_REGION,
  LEGAL_ENTITY,
  PRIVACY_EMAIL,
} from "@/components/pages/legal/legal-meta";

export const metadata = legalMetadata("dpa");

export default function DPAPage() {
  return (
    <LegalPageShell
      slug="dpa"
      intro={
        <>
          <p>
            When you use Undangon to hold other people&apos;s personal data —
            your guests&apos; names, their photographs, their RSVP details —
            two roles exist. <strong>You are the controller</strong>: you decide
            whose data goes in and why. <strong>Undangon is the
            processor</strong>: we hold and display it on your instructions.
          </p>
          <p>
            This page sets out the terms governing that relationship. It is
            required by <strong>UU PDP Art. 51</strong> (the processor acts only
            on the controller&apos;s instruction) and{" "}
            <strong>GDPR Art. 28(3)</strong> (which prescribes what such a
            contract must contain). It forms part of the{" "}
            <Link href="/terms-of-service">Terms of Service</Link> and takes
            effect automatically — you do not need to sign anything. If your
            organisation requires a countersigned copy, write to{" "}
            <a href={`mailto:${PRIVACY_EMAIL}`}>{PRIVACY_EMAIL}</a>.
          </p>
        </>
      }
      sections={[
        {
          id: "scope",
          heading: "Scope of the processing",
          body: (
            <>
              <LegalTable>
                <table>
                  <thead>
                    <tr>
                      <th>Item</th>
                      <th>Detail</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>Subject matter</td>
                      <td>
                        Hosting, storing, rendering and publishing the digital
                        invitations you create.
                      </td>
                    </tr>
                    <tr>
                      <td>Duration</td>
                      <td>
                        For as long as your account exists, plus the retention
                        and backup windows in the{" "}
                        <Link href="/privacy-policy">Privacy Policy</Link>.
                      </td>
                    </tr>
                    <tr>
                      <td>Nature and purpose</td>
                      <td>
                        Storage, structured editing, image and audio processing,
                        server-side rendering and public delivery of invitation
                        pages; storage of a guest list, issuing each guest a
                        personalised link, recording their RSVP, recording
                        self-declared replies from readers who have no personalised
                        link, and recording arrival at check-in.
                      </td>
                    </tr>
                    <tr>
                      <td>Categories of data subject</td>
                      <td>
                        Your guests, hosts, and anyone else you name or depict
                        in an invitation; members of your team space; anyone you
                        give a check-in link to; and{" "}
                        <strong>anyone who leaves a wish</strong> on a published
                        invitation, who may be a stranger to you as well as to us.
                        Most of these people are{" "}
                        <strong>not Undangon users</strong> and have no
                        relationship with us — which is precisely why this
                        agreement exists.
                      </td>
                    </tr>
                    <tr>
                      <td>Categories of personal data</td>
                      <td>
                        Names, photographs, event dates and locations,
                        salutations, and any contact or response details you
                        choose to collect through content fields. Where you use
                        the guest list: guest names, phone numbers, email
                        addresses, group labels, RSVP answers and party sizes, and
                        timestamps for when a guest opened their link and arrived
                        at the event. Where you use the wishes wall: the name and
                        message each writer submits, and whether they said they
                        were coming —{" "}
                        <strong>published on your invitation by design</strong>,
                        not merely stored. Stored alongside those, and{" "}
                        <em>not</em> published: the name and answer of a reader who
                        replies without a personalised link, which is self-declared
                        and is never counted toward your attendance figures.
                      </td>
                    </tr>
                    <tr>
                      <td>Moderation, and its limits</td>
                      <td>
                        You decide what stays on your wishes wall: you may hide or
                        delete any wish, and close submissions. You{" "}
                        <strong>may not edit</strong> one — the platform does not
                        permit it, so a message can never be altered and left
                        published under its author&apos;s name.
                      </td>
                    </tr>
                    <tr>
                      <td>Sending on your behalf</td>
                      <td>
                        <strong>We do not.</strong> Invitation messages are
                        composed in your browser and sent from your own WhatsApp
                        account, so no guest contact detail is transmitted by us
                        to any third party. If that ever changes, the provider
                        will be listed on{" "}
                        <Link href="/sub-processors">Sub-processors</Link> before
                        it is used.
                      </td>
                    </tr>
                    <tr>
                      <td>Special category data</td>
                      <td>
                        Not requested and not required. Invitations often imply
                        religious or cultural context; you should not enter
                        health data, precise religious affiliation records, or
                        other special-category data into Undangon.
                      </td>
                    </tr>
                  </tbody>
                </table>
              </LegalTable>
            </>
          ),
        },
        {
          id: "instructions",
          heading: "We act only on your instructions",
          body: (
            <>
              <p>
                We process personal data only as needed to provide the service,
                as documented in these terms, or as you otherwise instruct us in
                writing. We will not process it for our own purposes, and we
                will not sell it or use it to train models.
              </p>
              <p>
                If a law requires us to process data beyond your instructions,
                we will tell you before we do, unless that law forbids us from
                telling you. If we believe an instruction of yours breaches data
                protection law, we will say so.
              </p>
            </>
          ),
        },
        {
          id: "confidentiality",
          heading: "Confidentiality",
          body: (
            <>
              <p>
                Access to your data is restricted to the people who need it to
                run or support the service. They are bound by confidentiality
                obligations that survive the end of their engagement, and their
                access is granted on a least-privilege basis and reviewed when
                their role changes.
              </p>
            </>
          ),
        },
        {
          id: "security-measures",
          heading: "Security measures",
          body: (
            <>
              <p>
                We maintain technical and organisational measures appropriate to
                the risk, as UU PDP Art. 39 and GDPR Art. 32 require. In summary:
                encryption in transit, hashed credentials, HTTP-only session
                cookies with a short expiry, server-side authorisation on every
                space-scoped read and write, isolated per-space asset access,
                and regular backups.
              </p>
              <p>
                The <Link href="/security">Security</Link> page carries the
                current detail and is updated as the controls change.
              </p>
            </>
          ),
        },
        {
          id: "sub-processors",
          heading: "Sub-processors",
          body: (
            <>
              <p>
                You give general authorisation for us to engage sub-processors.
                The current list is published at{" "}
                <Link href="/sub-processors">/sub-processors</Link>, with what
                each does and where it is located.
              </p>
              <p>
                Before adding or replacing a sub-processor we will give{" "}
                <strong>30 days&apos; notice</strong>. If you reasonably object
                on data protection grounds within that window, tell us; if we
                cannot offer an alternative, you may terminate the affected
                service and receive a pro-rata refund of prepaid fees.
              </p>
              <p>
                Each sub-processor is bound by written terms no less protective
                than these, and we remain fully liable to you for their
                performance.
              </p>
            </>
          ),
        },
        {
          id: "assistance",
          heading: "Helping you meet your own obligations",
          body: (
            <>
              <p>We will assist you, at your reasonable request, with:</p>
              <ul>
                <li>
                  <strong>Data subject requests.</strong> If a guest contacts us
                  directly about data in your invitation, we will not answer for
                  you — we will refer them to you and tell you promptly.
                </li>
                <li>
                  <strong>Data protection impact assessments</strong> and prior
                  consultation with a supervisory authority, by providing the
                  information about our processing that you need.
                </li>
                <li>
                  <strong>Breach handling</strong> — see the next section.
                </li>
              </ul>
            </>
          ),
        },
        {
          id: "breach",
          heading: "Personal data breaches",
          body: (
            <>
              <p>
                We will notify you <strong>without undue delay and within 72
                hours</strong> of becoming aware of a personal data breach
                affecting your data — and within <strong>3 × 24 hours</strong>{" "}
                where UU PDP Art. 46 sets that deadline. The notice will
                describe what happened, the categories and approximate volume of
                data involved, the likely consequences, and the steps taken or
                proposed.
              </p>
              <p>
                Notifying the authority and affected individuals is the
                controller&apos;s duty — yours. We will give you the information
                you need to do it.
              </p>
            </>
          ),
        },
        {
          id: "transfers",
          heading: "International transfers",
          body: (
            <>
              <p>
                Data is processed in {HOSTING_REGION}, and some sub-processors
                operate elsewhere. Where a transfer leaves Indonesia we rely on
                the adequacy or safeguard mechanisms in UU PDP Art. 56; where
                data of people in the EU or UK is transferred, the European
                Commission&apos;s Standard Contractual Clauses are incorporated
                into our contracts with the receiving party.
              </p>
            </>
          ),
        },
        {
          id: "audit",
          heading: "Audit and evidence",
          body: (
            <>
              <p>
                We will make available the information reasonably necessary to
                demonstrate compliance with this agreement. In the first
                instance that means our published security documentation and
                written answers to a security questionnaire.
              </p>
              <p>
                Where that is genuinely insufficient, you may audit us — once in
                any 12-month period, on 30 days&apos; written notice, during
                business hours, without disrupting the service, at your cost,
                and subject to confidentiality. An audit may not access data
                belonging to other customers.
              </p>
            </>
          ),
        },
        {
          id: "deletion",
          heading: "Return and deletion",
          body: (
            <>
              <p>
                You can export or delete your data at any time while your
                account is open. On termination we delete personal data
                processed on your behalf according to the retention schedule in
                the <Link href="/privacy-policy">Privacy Policy</Link>: live
                systems within 30 days, backups as they age out of a rolling
                35-day cycle. We keep only what law obliges us to keep, and it
                stays subject to these terms while we hold it.
              </p>
            </>
          ),
        },
        {
          id: "precedence",
          heading: "Precedence",
          body: (
            <>
              <p>
                Where this agreement conflicts with the{" "}
                <Link href="/terms-of-service">Terms of Service</Link> on a data
                protection matter, this agreement prevails. Everything else in
                the Terms of Service, including the liability provisions,
                continues to apply. {LEGAL_ENTITY} is the processor party to
                this agreement.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}
