import Link from "next/link";
import {
  LegalPageShell,
  legalMetadata,
} from "@/components/pages/legal/legal-page-shell";
import { LegalTable } from "@/components/pages/legal/legal-article";
import {
  HOSTING_REGION,
  PRIVACY_EMAIL,
} from "@/components/pages/legal/legal-meta";

export const metadata = legalMetadata("sub-processors");

/**
 * ⚠️ Operator note: this list is a legal disclosure, not marketing copy. Every
 * row must match a vendor that actually receives data, and a vendor that
 * receives data must have a row. Update it *before* wiring a new service in —
 * the DPA promises 30 days' notice ahead of a change, which you cannot give
 * retroactively.
 *
 * Rows marked `planned` are declared deliberately: naming them now means the
 * 30-day clock is already running when the integration lands.
 */
type SubProcessor = {
  name: string;
  purpose: string;
  data: string;
  location: string;
  status: "active" | "planned" | "unconfirmed";
};

const SUB_PROCESSORS: SubProcessor[] = [
  {
    name: "Application & database hosting",
    purpose:
      "Runs the Undangon web app, the API and the PostgreSQL database that stores accounts, invitations and templates.",
    data: "All account and content data",
    location: HOSTING_REGION,
    status: "unconfirmed",
  },
  {
    name: "Fontsource (Open Source Collective) / jsDelivr CDN",
    purpose:
      "Supplies the open-source web font catalogue and font files used by the editor's font picker and by published invitations.",
    data: "IP address and user agent of the visitor requesting a font file",
    location: "Global CDN",
    status: "active",
  },
  {
    name: "Transactional email delivery",
    purpose:
      "Sends password resets, team invitations and account notices. Not yet configured — Undangon does not currently send email.",
    data: "Recipient email address, message content",
    location: "To be confirmed",
    status: "planned",
  },
  {
    name: "Payment processing",
    purpose:
      "Will handle subscription and template payments once paid plans launch. Card data will go to the processor directly and will never reach Undangon's servers.",
    data: "Billing name, email, payment instrument, transaction outcome",
    location: "To be confirmed",
    status: "planned",
  },
];

const STATUS_LABEL: Record<SubProcessor["status"], string> = {
  active: "In use",
  planned: "Planned — not yet processing data",
  unconfirmed: "In use — provider being finalised",
};

export default function SubProcessorsPage() {
  return (
    <LegalPageShell
      slug="sub-processors"
      intro={
        <>
          <p>
            A sub-processor is a third party that processes personal data on
            Undangon&apos;s behalf. Publishing the list is required by the{" "}
            <Link href="/dpa">Data Processing Agreement</Link>, and it is the
            page to check if you need to know exactly who touches your data.
          </p>
          <p>
            We keep this list short on purpose. Every vendor added is a vendor
            your guests&apos; data has to trust.
          </p>
        </>
      }
      sections={[
        {
          id: "current-list",
          heading: "Current sub-processors",
          body: (
            <>
              <LegalTable>
                <table>
                  <thead>
                    <tr>
                      <th>Sub-processor</th>
                      <th>What it does</th>
                      <th>Data it sees</th>
                      <th>Location</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {SUB_PROCESSORS.map((sp) => (
                      <tr key={sp.name}>
                        <td className="font-medium text-foreground">
                          {sp.name}
                        </td>
                        <td>{sp.purpose}</td>
                        <td>{sp.data}</td>
                        <td>{sp.location}</td>
                        <td>{STATUS_LABEL[sp.status]}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </LegalTable>
              <p>
                Uploaded images and audio are currently stored on the
                application server&apos;s own disk rather than with a separate
                storage vendor. If that changes, the storage provider will be
                added here first.
              </p>
            </>
          ),
        },
        {
          id: "embedded",
          heading: "Content embedded by template authors",
          body: (
            <>
              <p>
                A designer can place a map or a video player into a template.
                When a visitor opens an invitation containing one, their browser
                contacts that provider directly, and the provider may set its
                own cookies and see the visitor&apos;s IP address.
              </p>
              <p>
                Those providers are not Undangon&apos;s sub-processors — we
                never send them your data, the visitor&apos;s browser does. If
                that matters for your event, avoid embedded blocks in your
                invitation.
              </p>
            </>
          ),
        },
        {
          id: "notice",
          heading: "How you hear about changes",
          body: (
            <>
              <p>
                We give <strong>30 days&apos; notice</strong> before a new
                sub-processor begins processing customer data. To be notified,
                email{" "}
                <a
                  href={`mailto:${PRIVACY_EMAIL}?subject=Sub-processor%20notifications`}
                >
                  {PRIVACY_EMAIL}
                </a>{" "}
                and ask to be added to the list.
              </p>
              <p>
                You may object to a new sub-processor on reasonable data
                protection grounds within the notice period. The objection
                process, and what happens if we cannot resolve it, is set out in
                the <Link href="/dpa">DPA</Link>.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}
