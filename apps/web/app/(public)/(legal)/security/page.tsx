import Link from "next/link";
import {
  LegalPageShell,
  legalMetadata,
} from "@/components/pages/legal/legal-page-shell";
import {
  HOSTING_REGION,
  SECURITY_EMAIL,
} from "@/components/pages/legal/legal-meta";

export const metadata = legalMetadata("security");

export default function SecurityPage() {
  return (
    <LegalPageShell
      slug="security"
      intro={
        <>
          <p>
            This page describes the controls Undangon actually has today. It is
            written to be checkable rather than reassuring — where something is
            not yet in place, it says so, because a security page that overstates
            is worse than one that admits a gap.
          </p>
          <p>
            Undangon is <strong>not currently certified</strong> against ISO/IEC
            27001 or SOC 2. Our roadmap toward a formal information security
            management system is tracked internally and summarised in section 7.
          </p>
        </>
      }
      sections={[
        {
          id: "accounts",
          heading: "Accounts and sessions",
          body: (
            <>
              <ul>
                <li>
                  Passwords are stored only as salted hashes. Nobody at Undangon
                  can read your password, and we will never ask you for it.
                </li>
                <li>
                  Sessions use a signed token in an <code>HttpOnly</code>{" "}
                  cookie, so page scripts cannot read it. The cookie is{" "}
                  <code>SameSite=Lax</code> and marked <code>Secure</code> in
                  production, meaning it is only ever sent over HTTPS.
                </li>
                <li>
                  Sessions expire after <strong>two hours</strong>. An active
                  session refreshes itself; an idle one requires signing in
                  again.
                </li>
                <li>
                  API keys are available for programmatic access and can be
                  revoked independently of your password.
                </li>
                <li>
                  <strong>Not yet available:</strong> multi-factor
                  authentication, and a self-service view of active sessions.
                  Both are on the roadmap.
                </li>
              </ul>
            </>
          ),
        },
        {
          id: "authorisation",
          heading: "Who can reach what",
          body: (
            <>
              <p>
                Every invitation, template and uploaded asset belongs to a{" "}
                <strong>space</strong> — either your private personal space or a
                team you are a member of. Access is decided{" "}
                <strong>on the server</strong>, on every read and every write.
                Hiding a button in the interface is not how we enforce
                permissions.
              </p>
              <ul>
                <li>
                  Assets are scoped: private to a space, shared with a team, or
                  part of the curated platform library. A member of one space
                  cannot enumerate or fetch another space&apos;s media.
                </li>
                <li>
                  Only a published invitation or a public template is readable
                  without signing in. Drafts and private work are not.
                </li>
                <li>
                  Roles separate customers, designers and administrators, and
                  the route guards and the menu read the same role definitions
                  so a hidden menu item never hides a reachable route.
                </li>
              </ul>
            </>
          ),
        },
        {
          id: "data",
          heading: "Data handling",
          body: (
            <>
              <ul>
                <li>
                  All traffic between your browser and Undangon runs over TLS.
                </li>
                <li>
                  Application data lives in a PostgreSQL database in{" "}
                  {HOSTING_REGION}, encrypted at rest at the storage layer.
                </li>
                <li>
                  Uploaded filenames are randomised on upload, so a file&apos;s
                  URL cannot be guessed from the name you gave it.
                </li>
                <li>
                  Documents keep up to <strong>10 versions</strong>, so an
                  accidental edit can be rolled back without a restore from
                  backup.
                </li>
                <li>
                  The backend sends <strong>no telemetry</strong> to its
                  framework vendor — it is switched off in configuration.
                </li>
              </ul>
            </>
          ),
        },
        {
          id: "application",
          heading: "Application security",
          body: (
            <>
              <ul>
                <li>
                  Browser requests reach the API through the web app&apos;s own
                  origin, so the session cookie is first-party and never crosses
                  sites. Credentialed cross-origin requests are restricted to an
                  explicit allow-list.
                </li>
                <li>
                  Uploads are restricted by MIME type to images and audio, and
                  images are re-encoded during processing rather than served
                  back byte-for-byte.
                </li>
                <li>
                  Invitation content is stored as structured project data and
                  rendered through one shared renderer, so the published page,
                  the preview and the editor canvas agree — and there is a single
                  place to harden rather than three.
                </li>
                <li>
                  Dependencies are managed in a single lockfile across the
                  monorepo so a vulnerable transitive package can be found and
                  bumped in one place.
                </li>
              </ul>
            </>
          ),
        },
        {
          id: "availability",
          heading: "Backups and continuity",
          body: (
            <>
              <p>
                The database is backed up on a rolling cycle with a retention
                window of <strong>35 days</strong>. Restores are the recovery
                path for infrastructure failure; version history is the recovery
                path for user error.
              </p>
              <p>
                A published invitation depends on the same infrastructure as the
                app. We do not yet offer a formal uptime commitment; one will
                accompany paid plans.
              </p>
            </>
          ),
        },
        {
          id: "disclosure",
          heading: "Reporting a vulnerability",
          body: (
            <>
              <p>
                If you have found a security problem, we want to hear about it.
                Email{" "}
                <a href={`mailto:${SECURITY_EMAIL}`}>{SECURITY_EMAIL}</a> with
                enough detail to reproduce it.
              </p>
              <p>What you can expect from us:</p>
              <ul>
                <li>Acknowledgement within 3 business days.</li>
                <li>An assessment and planned fix date within 10 business days.</li>
                <li>Credit in the fix notes if you would like it.</li>
                <li>
                  No legal action against you for good-faith research that
                  follows the rules below.
                </li>
              </ul>
              <p>What we ask of you:</p>
              <ul>
                <li>
                  Give us reasonable time to fix the issue before disclosing it
                  publicly.
                </li>
                <li>
                  Do not access, modify or delete data belonging to anyone else
                  — use your own test account.
                </li>
                <li>
                  No denial-of-service testing, no spam, no social engineering
                  of our people or our vendors, and no physical attacks.
                </li>
              </ul>
              <p>
                We do not currently run a paid bug bounty. A confirmed breach is
                handled under the notification timelines in the{" "}
                <Link href="/privacy-policy">Privacy Policy</Link> and the{" "}
                <Link href="/dpa">DPA</Link>.
              </p>
            </>
          ),
        },
        {
          id: "roadmap",
          heading: "What we are working on next",
          body: (
            <>
              <p>
                Stated plainly so you can judge the gap between where we are and
                where we intend to be:
              </p>
              <ul>
                <li>Multi-factor authentication and visible session management.</li>
                <li>
                  A documented information security management system aligned to{" "}
                  <strong>ISO/IEC 27001</strong>, with the privacy extension{" "}
                  <strong>ISO/IEC 27701</strong> mapped onto our UU PDP and GDPR
                  obligations.
                </li>
                <li>
                  Automated dependency and secret scanning in continuous
                  integration.
                </li>
                <li>Formal access reviews and an audited admin action log.</li>
                <li>An independent penetration test, with a summary published here.</li>
              </ul>
            </>
          ),
        },
      ]}
    />
  );
}
