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

              <h3>Links that act as keys</h3>
              <p>
                Three things in Undangon are reached by a{" "}
                <strong>random, unguessable link</strong> rather than by signing
                in: a team&apos;s share link, a guest&apos;s personalised
                invitation link (<code>?to=…</code>), and a check-in link for
                whoever is on the door. Each code is generated from a
                cryptographic random source and is long enough that guessing one
                is not a practical attack.
              </p>
              <p>
                We state the trade plainly, because it is a deliberate one:{" "}
                <strong>
                  whoever holds a guest&apos;s link can see that guest&apos;s
                  name and reply on their behalf
                </strong>
                , and whoever holds a check-in link can mark guests as arrived.
                Requiring guests to create an account to RSVP would make the
                feature unusable, and every comparable product makes the same
                choice. What we do to keep it contained:
              </p>
              <ul>
                <li>
                  A guest link reveals <strong>only that one guest</strong> — never
                  the list. A check-in link reveals running totals and reveals a
                  guest only in exchange for that guest&apos;s own code.
                </li>
                <li>
                  Guest phone numbers and email addresses are{" "}
                  <strong>never returned</strong> to a page reached by a guest
                  link.
                </li>
                <li>
                  Every miss — unknown code, a code from another event, an
                  unpublished invitation — answers the same way, so a link cannot
                  be used to discover which codes or events exist.
                </li>
                <li>
                  A check-in link is revoked by replacing it, which takes effect
                  immediately.
                </li>
                <li>
                  Personalised pages are excluded from search engines both in{" "}
                  <code>robots.txt</code> and per page.
                </li>
                <li>
                  A guest&apos;s link is <strong>never handed to a third party</strong>.
                  Anything a customer embedded on their page — a map, a video — is
                  told at most our origin and never the address of the invitation
                  it sits on. The same holds for the <em>Bagikan</em> button: what
                  it copies is the invitation&apos;s <strong>general</strong> link,
                  rebuilt without the guest&apos;s code, so forwarding it to a group
                  chat cannot pass on the ability to reply as that guest.
                </li>
              </ul>
              <p>
                What this does <em>not</em> include, stated so nobody assumes
                otherwise: guest links do not expire on a timer, and there is no
                per-guest revocation short of deleting the guest.
              </p>

              <h3>Where there is no key at all</h3>
              <p>
                Two things can be sent by anyone who can open a published
                invitation, and we would rather say so than let the paragraph above
                imply otherwise. There is no code in front of either.
              </p>
              <ul>
                <li>
                  A message on the <strong>wishes wall</strong> (
                  <em>Ucapan &amp; Doa</em>). Anyone with the link can write on it —
                  that is the entire point of a public guestbook.
                </li>
                <li>
                  An <strong>attendance answer without a personalised link</strong>.
                  Most people open an invitation from a link that was forwarded to
                  them rather than addressed to them, so the reply form asks for a
                  name and accepts it. What that produces is a{" "}
                  <strong>self-declared note, not a confirmed guest</strong>: it is
                  stored beside the wishes, it is never counted toward the
                  host&apos;s attendance figures, and it cannot change what a named
                  guest has replied. A host who needs a strict list can switch this
                  off and require the personalised link.
                </li>
              </ul>
              <p>What stands in for the missing key, on both:</p>
              <ul>
                <li>
                  A <strong>rate limit</strong> per visitor on both reading and
                  writing.
                </li>
                <li>
                  A <strong>hidden field</strong> that automated submitters fill in
                  and people never see. Anything that fills it is accepted and
                  quietly discarded.
                </li>
                <li>
                  A message containing a <strong>link</strong> is held back for the
                  host rather than published, because links are how a public wall
                  becomes worth spamming.
                </li>
                <li>
                  Length limits, repeat suppression, and a ceiling on how many
                  submissions one invitation will accept.
                </li>
                <li>
                  The host can <strong>hide any wish</strong> and can{" "}
                  <strong>close submissions</strong> once the event is over — which
                  closes both of these at once.
                </li>
              </ul>
              <p>
                Two honest limitations. The rate limit is held{" "}
                <strong>in the memory of a single server process</strong>: it
                resets when we deploy, and it counts separately per process if more
                than one is running. And a host <em>cannot edit</em> a submission —
                only hide or delete it — which is deliberate, because rewriting
                somebody&apos;s words while leaving their name on them would be a
                worse feature than any it replaced.
              </p>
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
                  Uploaded images are re-encoded on arrival, and{" "}
                  <strong>camera metadata is not kept</strong> — including any
                  location a phone recorded when the photo was taken. Images
                  chosen through the Undangon editor are also converted in your
                  browser before they are sent, so that data does not leave your
                  device at all.
                </li>
                <li>
                  Video and audio files are stored{" "}
                  <strong>exactly as you upload them</strong>. We do not
                  re-encode them, which also means we do not strip anything they
                  carry — a clip recorded on a phone may still contain the time
                  it was taken and, depending on the device, where. Remove that
                  before uploading if it matters to you. Video is limited to
                  10&nbsp;MB per file; longer footage is better embedded from
                  YouTube or Vimeo, which keeps it off our servers entirely.
                </li>
                <li>
                  Animation files (Lottie) are{" "}
                  <strong>parsed and rebuilt on arrival</strong>: only a file
                  that really is an animation is stored, it is saved under a file
                  type we set rather than one the uploader claims, and any
                  embedded scripting the format allows is removed. The player
                  used on a published invitation cannot run that scripting at
                  all. Only administrators can add animations, to a shared
                  library everyone draws from.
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
                  Uploads are restricted by MIME type to images, audio, video
                  and animations, and images are re-encoded during processing
                  rather than served back byte-for-byte.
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
                  <strong>Rate limiting that survives more than one server.</strong>{" "}
                  The counter lives in the memory of a single process, so it is
                  per-instance and it resets on deploy. Where a request carries an
                  unguessable code — a guest replying from their own link, or a
                  check-in scan — that limit is only a backstop, because the code is
                  what actually protects the route. But{" "}
                  <strong>
                    two things can be sent by anyone holding an invitation&apos;s
                    public address
                  </strong>
                  : a message on the wishes wall, and an attendance answer from a
                  reader who has no personalised link. For those the rate limit is a
                  primary control, and a weak one. That is a real reduction in
                  assurance, and it is why both go through the same additional guards
                  — a hidden decoy field, quarantine of anything containing a link,
                  collapsing of repeat submissions, and a ceiling per invitation.
                  Moving the counter to shared storage is the single highest-value
                  item on this list.
                </li>
                <li>
                  <strong>Retention enforced in code</strong> for guest lists, so
                  a list is removed on a stated schedule after an event rather
                  than only when its invitation is deleted.
                </li>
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
