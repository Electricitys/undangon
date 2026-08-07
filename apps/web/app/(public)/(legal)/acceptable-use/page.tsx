import Link from "next/link";
import {
  LegalPageShell,
  legalMetadata,
} from "@/components/pages/legal/legal-page-shell";
import { CONTACT_EMAIL } from "@/components/pages/legal/legal-meta";

export const metadata = legalMetadata("acceptable-use");

export default function AcceptableUsePage() {
  return (
    <LegalPageShell
      slug="acceptable-use"
      intro={
        <>
          <p>
            Undangon publishes pages to the open internet under our name and our
            infrastructure. This policy is the short list of things you may not
            do with it. It applies to invitations, templates, uploaded media,
            profile content and API use alike, and it forms part of the{" "}
            <Link href="/terms-of-service">Terms of Service</Link>.
          </p>
        </>
      }
      sections={[
        {
          id: "content",
          heading: "Content you may not publish",
          body: (
            <>
              <ul>
                <li>
                  <strong>Other people&apos;s work.</strong> Photographs,
                  illustrations, fonts, music or designs you do not own and are
                  not licensed to use.
                </li>
                <li>
                  <strong>Other people&apos;s data without their
                  agreement.</strong> Publishing someone&apos;s name, likeness
                  or contact details on a public page without their consent.
                </li>
                <li>
                  <strong>Sexual content involving minors</strong>, in any form.
                  This is reported to the authorities, not warned about.
                </li>
                <li>
                  <strong>Incitement to violence or hatred</strong> against
                  people on the basis of religion, ethnicity, race, nationality,
                  gender, disability or sexual orientation.
                </li>
                <li>
                  <strong>Harassment</strong> — content targeting a specific
                  person to threaten, humiliate or intimidate them.
                </li>
                <li>
                  <strong>Deception.</strong> Impersonating a person or
                  organisation, fake events designed to collect money or data,
                  or invitations built to look like a bank, a government body or
                  another company.
                </li>
                <li>
                  <strong>Malware and phishing</strong> — links or files
                  intended to compromise a visitor&apos;s device or credentials.
                </li>
                <li>
                  <strong>Unlawful goods and gambling</strong> where prohibited
                  by Indonesian law or the law where the event takes place.
                </li>
              </ul>
              <p>
                Cultural and religious celebration is exactly what this product
                is for. Nothing above is aimed at it.
              </p>
            </>
          ),
        },
        {
          id: "platform",
          heading: "Things you may not do to the platform",
          body: (
            <>
              <ul>
                <li>
                  Probing, scanning or testing the security of the service
                  outside the disclosure rules on the{" "}
                  <Link href="/security">Security</Link> page.
                </li>
                <li>
                  Accessing another user&apos;s space, account or media, or
                  trying to.
                </li>
                <li>
                  Automated scraping of the template catalog, or bulk copying of
                  designers&apos; work.
                </li>
                <li>
                  Load that degrades the service for others — flooding the API,
                  creating accounts in bulk, or using Undangon as a general file
                  host or content delivery network for unrelated media.
                </li>
                <li>
                  Reselling access to Undangon, or republishing another
                  designer&apos;s template as your own.
                </li>
                <li>
                  Circumventing plan limits, access controls or billing.
                </li>
              </ul>
            </>
          ),
        },
        {
          id: "enforcement",
          heading: "What happens if this policy is breached",
          body: (
            <>
              <p>
                We aim to be proportionate. In most cases the first step is a
                message explaining the problem with a chance to fix it.
              </p>
              <ol>
                <li>
                  <strong>Notice.</strong> We describe the issue and give you a
                  deadline to resolve it.
                </li>
                <li>
                  <strong>Unpublish.</strong> If it is not resolved, we take the
                  page offline while leaving your account and data intact.
                </li>
                <li>
                  <strong>Suspension.</strong> For repeated or serious breaches,
                  the account is suspended.
                </li>
                <li>
                  <strong>Termination.</strong> For severe or unlawful content
                  — child sexual abuse material, credible threats, active
                  phishing — we act immediately, without prior notice, and
                  report it where the law requires.
                </li>
              </ol>
              <p>
                Where we act without notice, we will tell you afterwards and
                explain why, unless the law prevents us. If you think we got it
                wrong, reply to the enforcement notice or write to{" "}
                <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> — a
                human reviews every appeal.
              </p>
            </>
          ),
        },
        {
          id: "reporting",
          heading: "Reporting a problem with a published invitation",
          body: (
            <>
              <p>
                If you have found an Undangon page that breaches this policy —
                including one that publishes your own personal data or your
                copyrighted work without permission — email{" "}
                <a href={`mailto:${CONTACT_EMAIL}?subject=Content%20report`}>
                  {CONTACT_EMAIL}
                </a>{" "}
                with the link and what is wrong with it.
              </p>
              <p>
                We acknowledge reports within 3 business days. Reports of
                illegal content are prioritised over everything else. If the
                complaint is that a page publishes your personal data, the{" "}
                <Link href="/privacy-policy#your-rights">erasure right</Link> in
                the Privacy Policy is also available to you.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}
