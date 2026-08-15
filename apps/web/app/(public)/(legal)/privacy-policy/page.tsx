import Link from "next/link";
import {
  LegalPageShell,
  legalMetadata,
} from "@/components/pages/legal/legal-page-shell";
import { LegalTable } from "@/components/pages/legal/legal-article";
import {
  CONTACT_EMAIL,
  HOSTING_REGION,
  LEGAL_ADDRESS,
  LEGAL_ENTITY,
  PRIVACY_EMAIL,
} from "@/components/pages/legal/legal-meta";

export const metadata = legalMetadata("privacy-policy");

export default function PrivacyPolicyPage() {
  return (
    <LegalPageShell
      slug="privacy-policy"
      intro={
        <>
          <p>
            This policy explains what {LEGAL_ENTITY} does with personal data. It
            is written to satisfy <strong>Indonesia&apos;s Law No. 27 of 2022 on
            Personal Data Protection (UU PDP)</strong>, and follows the structure
            of the <strong>EU General Data Protection Regulation (GDPR)</strong>{" "}
            so that users outside Indonesia get the same disclosures.
          </p>
          <p>
            Two things are worth knowing before the detail. First,{" "}
            <strong>a published invitation is public</strong> — anyone with the
            link can open it, and search engines may index it. Second,{" "}
            <strong>you decide what goes into an invitation</strong>; when you
            put your guests&apos; names or photos in one, you are the
            controller of that data and we process it on your instructions. The{" "}
            <Link href="/dpa">Data Processing Agreement</Link> covers that
            relationship.
          </p>
        </>
      }
      sections={[
        {
          id: "controller",
          heading: "Who is responsible for your data",
          body: (
            <>
              <p>
                The data controller is {LEGAL_ENTITY}, {LEGAL_ADDRESS}.
              </p>
              <p>
                For any question about this policy or to exercise the rights in
                section 8, contact{" "}
                <a href={`mailto:${PRIVACY_EMAIL}`}>{PRIVACY_EMAIL}</a>. For
                anything else, <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
              </p>
              <p>
                We answer privacy requests within <strong>3 × 24 hours</strong>{" "}
                where UU PDP requires it, and in all cases within{" "}
                <strong>30 days</strong> — the GDPR Art. 12(3) deadline.
              </p>
            </>
          ),
        },
        {
          id: "data-we-collect",
          heading: "What we collect, and why",
          body: (
            <>
              <p>
                We collect only what the product needs to work. There is no
                advertising network, no data broker, and no behavioural
                profiling.
              </p>

              <h3>Account data</h3>
              <p>
                Your <strong>email address</strong>, <strong>username</strong>,
                an optional <strong>display name</strong> and an optional{" "}
                <strong>avatar image</strong>. Email and username are required
                because they identify your account and let us reach you about it.
              </p>

              <h3>Content you create</h3>
              <p>
                The invitations and templates you build, including their design,
                their text, their uploaded images and audio, and the values you
                enter into content fields. This routinely contains the personal
                data of third parties — the names of a couple, a family, a
                venue, or photographs of people. We store it because storing it
                is the service.
              </p>
              <p>
                One thing we deliberately do <strong>not</strong> keep. A photo
                taken on a phone usually carries hidden metadata — the device, the
                exact moment, and often the location, accurate enough to identify
                a home. Because a published invitation is a public page, that data
                would otherwise be readable by anyone who opened it, about
                everyone in the photograph and not only about you.{" "}
                <strong>
                  We strip it: uploaded images are re-encoded and their camera
                  metadata is discarded.
                </strong>{" "}
                Images chosen through the editor are converted in your browser
                first, so it never reaches us. We do not read this data, store it,
                or use it for anything — see{" "}
                <Link href="/security">Security</Link>.
              </p>
              <p>
                If you add a gift section (<em>kado digital</em>), that content
                includes the <strong>bank or e-wallet account details you type
                into it</strong>. Two things follow, and both are worth being
                blunt about: they are <strong>published</strong>, not merely
                stored — anyone who opens your invitation can read and copy them,
                which is the entire point of the feature — and we treat them like
                any other text on your page. We do not verify them, we cannot
                correct them, and putting the wrong number there means guests
                send money to the wrong account.
              </p>

              <h3>Guest lists and RSVP replies</h3>
              <p>
                If you use the guest list, we store the details you enter about
                each guest — their <strong>name</strong>, and optionally a{" "}
                <strong>phone number</strong>, <strong>email address</strong> and
                a group label — together with a randomly generated code that
                gives that guest their own link to your invitation. If a guest
                replies, we store their <strong>answer</strong>, the{" "}
                <strong>number of people</strong> they are bringing, and the time
                they replied and first opened the link. If you use check-in, we
                store when they arrived. A reply sent this way is{" "}
                <strong>not</strong> published on the page — only you see it.
              </p>
              <p>
                <strong>Most of these people are not Undangon users</strong>, and
                have no relationship with us at all. You are the controller of
                that data and we process it strictly on your instructions — see
                the <Link href="/dpa">Data Processing Agreement</Link>, which
                names guests as a category of data subject. Two consequences
                worth stating plainly: a guest&apos;s link is a{" "}
                <strong>capability</strong>, so whoever holds it can read that
                guest&apos;s name and reply on their behalf; and{" "}
                <strong>we do not send anything to your guests</strong> — the
                WhatsApp message is composed in your browser and sent from your
                own phone, so no guest phone number leaves our servers on its
                way to a third party.
              </p>
              <p>
                Deleting an invitation deletes its guest list with it.
              </p>

              <h3>Wishes, and replies sent without a personal link</h3>
              <p>
                If a customer adds the wishes wall (<em>Ucapan &amp; Doa</em>) to
                their invitation, anyone who opens that invitation can leave a
                message. We store the <strong>name</strong> and{" "}
                <strong>message</strong> they typed, optionally whether they said
                they were coming, and when they wrote it. We do{" "}
                <strong>not</strong> store the writer&apos;s IP address.
              </p>
              <p>
                Stored alongside those, and with the same fields and the same
                retention, are{" "}
                <strong>attendance replies sent without a personal link</strong> —
                someone who opened a forwarded invitation, typed a name, and said
                whether they were coming. These carry no message and are{" "}
                <strong>not published on the page</strong>; only the customer sees
                them. They are self-declared, we do not verify them, and they are
                kept apart from the guest-list replies described below because they
                are not the same kind of statement: nobody has confirmed that the
                person typing the name is the person named.
              </p>
              <p>
                <strong>A wish is published, not merely stored.</strong> That is the
                difference between a wish and everything else on this page: a wish
                is written to be read by everyone who opens the invitation, and it
                stays there for as long as the invitation does. Anyone writing one
                should treat it exactly like a public comment, because that is what
                it is.
              </p>
              <p>
                The customer whose invitation it is decides what stays up — they
                can hide or delete any wish, and close submissions. They{" "}
                <strong>cannot edit</strong> the words: nobody gets to change what
                you wrote and leave your name on it. If you want a wish about you
                or by you taken down, ask the invitation&apos;s owner first; if
                that is not possible, write to{" "}
                <a href={`mailto:${PRIVACY_EMAIL}`}>{PRIVACY_EMAIL}</a> and we will
                act on it as a request to our customer.
              </p>

              <h3>Workspace data</h3>
              <p>
                The teams (spaces) you belong to, your role in them, and who
                invited you.
              </p>

              <h3>Technical data</h3>
              <p>
                Server logs recording request time, path, response status, and IP
                address. These exist to keep the service available and to
                investigate abuse and security incidents, and are not used to
                build a profile of you.
              </p>

              <h3>Payment data</h3>
              <p>
                Undangon does not currently take payments. When it does, card
                and bank details will be handled by a licensed payment
                processor, and we will receive only the outcome of a transaction
                — never your full card number. This policy will be updated
                before that goes live.
              </p>
              <p>
                <strong>A gift section is not a payment.</strong> It displays
                account details you chose to publish; a guest who sends you money
                does so directly, from their bank or wallet to yours. Undangon
                does not sit in the middle of that transfer, and never receives,
                holds, routes or learns the amount of it — so there is no
                transaction record here to give you, and nothing for us to
                refund or reverse if something goes wrong.
              </p>
            </>
          ),
        },
        {
          id: "lawful-basis",
          heading: "The lawful basis for each purpose",
          body: (
            <>
              <p>
                UU PDP Art. 20 and GDPR Art. 6 both require a stated basis for
                every processing purpose. Ours:
              </p>
              <LegalTable>
                <table>
                  <thead>
                    <tr>
                      <th>Purpose</th>
                      <th>Data used</th>
                      <th>Basis</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>Create and run your account</td>
                      <td>Account data</td>
                      <td>Performance of a contract</td>
                    </tr>
                    <tr>
                      <td>Store, render and publish your invitations</td>
                      <td>Content you create</td>
                      <td>Performance of a contract</td>
                    </tr>
                    <tr>
                      <td>
                        Store a guest list, address invitations to individual
                        guests, and record their replies
                      </td>
                      <td>Guest lists and RSVP replies</td>
                      <td>
                        Performance of a contract — with you. For the guests
                        themselves we act only as your processor.
                      </td>
                    </tr>
                    <tr>
                      <td>
                        Publish wishes left on an invitation, let its owner moderate
                        them, and record replies sent without a personal link
                      </td>
                      <td>Wishes and replies without a personal link</td>
                      <td>
                        Performance of a contract — with the customer. The writer
                        chooses to publish, or to reply, by submitting the form; we
                        act only as the customer&apos;s processor for what they
                        wrote.
                      </td>
                    </tr>
                    <tr>
                      <td>Keep the service secure and available</td>
                      <td>Technical data</td>
                      <td>Legitimate interest</td>
                    </tr>
                    <tr>
                      <td>Service emails (password reset, account notices)</td>
                      <td>Email address</td>
                      <td>Performance of a contract</td>
                    </tr>
                    <tr>
                      <td>Product news and marketing email</td>
                      <td>Email address</td>
                      <td>Consent — opt-in, withdrawable at any time</td>
                    </tr>
                    <tr>
                      <td>Meeting tax and accounting duties</td>
                      <td>Billing records</td>
                      <td>Legal obligation</td>
                    </tr>
                  </tbody>
                </table>
              </LegalTable>
              <p>
                Where we rely on consent you may withdraw it at any time; that
                does not affect processing already carried out.
              </p>
            </>
          ),
        },
        {
          id: "publishing",
          heading: "What happens when you publish an invitation",
          body: (
            <>
              <p>
                Publishing makes the invitation readable by{" "}
                <strong>anyone who has its link</strong>, without signing in, at
                a public address such as <code>/i/your-event</code>. That is the
                point of the feature — but it has consequences you should weigh
                before you publish:
              </p>
              <ul>
                <li>
                  The link is unlisted, not secret. It can be forwarded,
                  screenshotted, or shared in a group chat, and search engines
                  may find and index it.
                </li>
                <li>
                  Everything on the page is public, including guest names,
                  photos, the venue address and the event time.
                </li>
                <li>
                  Unpublishing takes the page down immediately from our side,
                  but we cannot remove copies other people already have, nor
                  control third-party caches we do not operate.
                </li>
              </ul>
              <p>
                Our advice: put on a published invitation only what you would be
                comfortable putting on a public web page, and get the agreement
                of the people whose names and photographs you include.
              </p>
            </>
          ),
        },
        {
          id: "cookies",
          heading: "Cookies and similar technologies",
          body: (
            <>
              <p>
                Undangon sets two cookies, both strictly necessary, and runs no
                analytics or advertising trackers. Because nothing we set is
                optional, there is no consent banner to click through. The{" "}
                <Link href="/cookie-policy">Cookie Policy</Link> lists each one
                with its purpose and lifetime.
              </p>
              <p>
                <strong>
                  A published invitation may also contain something its owner
                  embedded
                </strong>
                , and that is not ours to set or clear. Two deliberate choices
                limit it:
              </p>
              <ul>
                <li>
                  A <strong>map</strong> does not contact Google at all until the
                  guest taps <em>Tampilkan peta</em>. Opening an invitation makes
                  no request to Google and sets none of its cookies.
                </li>
                <li>
                  A <strong>video</strong> uses YouTube&apos;s no-cookie host, so
                  no tracking cookie is set unless the guest presses play. The
                  frame itself is still fetched from YouTube when the page loads.
                </li>
              </ul>
              <p>
                In neither case is the invitation&apos;s own address disclosed. A
                map embed is sent <strong>no referrer at all</strong>; a video
                embed is sent <strong>the site&apos;s origin only</strong> — that
                is, <code>undangon.com</code> and never the path or the{" "}
                <code>?to=</code> code. That matters because a guest&apos;s
                personalised link acts as a key, and we do not hand keys to
                anybody.
              </p>
            </>
          ),
        },
        {
          id: "sharing",
          heading: "Who else sees your data",
          body: (
            <>
              <p>
                We do not sell personal data and we do not share it for
                advertising. Data reaches third parties in four ways:
              </p>
              <ul>
                <li>
                  <strong>Sub-processors.</strong> Vendors that process data on
                  our behalf under contract — hosting, database, email delivery.
                  Each is listed on the{" "}
                  <Link href="/sub-processors">Sub-processors</Link> page.
                </li>
                <li>
                  <strong>People you share with.</strong> Members of a team
                  space you join can see that space&apos;s invitations and
                  templates. Anyone with a published link can see that page.
                </li>
                <li>
                  <strong>Content the invitation&apos;s owner embedded.</strong>{" "}
                  A customer may place a map or a video on their page. Those load
                  from Google or YouTube, which means a guest&apos;s browser
                  contacts that company <em>directly</em> and it sees the
                  guest&apos;s IP address, browser and the page they came from. We
                  never send it anything ourselves, and{" "}
                  <strong>
                    such a company is not a sub-processor — it does not process
                    anything on our behalf
                  </strong>
                  , which is why it is not on the Sub-processors page. What we do
                  to keep it contained is in{" "}
                  <Link href="/privacy-policy#cookies">Cookies</Link>.
                </li>
                <li>
                  <strong>Legal compulsion.</strong> A valid order from a court
                  or a competent authority. Where we are permitted to tell you,
                  we will.
                </li>
              </ul>
            </>
          ),
        },
        {
          id: "transfers",
          heading: "Where your data is processed",
          body: (
            <>
              <p>
                Our application and database run in {HOSTING_REGION}. Some
                sub-processors operate outside Indonesia, so using Undangon
                involves an international transfer of personal data.
              </p>
              <p>
                UU PDP Art. 56 permits such a transfer where the destination
                offers an adequate level of protection or where adequate
                safeguards are in place. For transfers that touch data of people
                in the EU or UK we rely on the European Commission&apos;s{" "}
                <strong>Standard Contractual Clauses</strong>, incorporated into
                our contracts with the relevant vendors.
              </p>
            </>
          ),
        },
        {
          id: "retention",
          heading: "How long we keep things",
          body: (
            <>
              <LegalTable>
                <table>
                  <thead>
                    <tr>
                      <th>Data</th>
                      <th>Kept for</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>Account data</td>
                      <td>
                        While the account is open. On deletion the account is
                        first marked deleted and hidden, then purged within{" "}
                        <strong>30 days</strong>.
                      </td>
                    </tr>
                    <tr>
                      <td>Invitations and templates (including drafts)</td>
                      <td>
                        While the account is open, or until you delete them.
                        Deleted with the account.
                      </td>
                    </tr>
                    <tr>
                      <td>Version history of a document</td>
                      <td>
                        The most recent 10 versions per document; older ones are
                        discarded automatically.
                      </td>
                    </tr>
                    <tr>
                      <td>Uploaded media</td>
                      <td>Until you delete it, or with the account.</td>
                    </tr>
                    <tr>
                      <td>Server logs</td>
                      <td>Up to 90 days.</td>
                    </tr>
                    <tr>
                      <td>Backups</td>
                      <td>
                        Up to 35 days on a rolling cycle — a deletion reaches
                        backups as they age out.
                      </td>
                    </tr>
                    <tr>
                      <td>Billing and tax records</td>
                      <td>
                        As long as Indonesian tax law requires, currently{" "}
                        <strong>10 years</strong>.
                      </td>
                    </tr>
                  </tbody>
                </table>
              </LegalTable>
            </>
          ),
        },
        {
          id: "your-rights",
          heading: "Your rights, and how to use them",
          body: (
            <>
              <p>
                UU PDP Arts. 5–15 and GDPR Arts. 15–22 give you the following
                rights over your personal data. Email{" "}
                <a href={`mailto:${PRIVACY_EMAIL}`}>{PRIVACY_EMAIL}</a> to
                exercise any of them; we may ask you to confirm your identity
                first, and we do not charge for a reasonable request.
              </p>
              <ul>
                <li>
                  <strong>Access</strong> — a copy of the personal data we hold
                  about you, and confirmation of how it is used.
                </li>
                <li>
                  <strong>Rectification</strong> — correction of data that is
                  wrong or incomplete. Most of it you can edit yourself in
                  account settings.
                </li>
                <li>
                  <strong>Erasure</strong> — deletion of your data, subject to
                  records we must keep by law.
                </li>
                <li>
                  <strong>Restriction and objection</strong> — pause processing,
                  or object to processing we base on legitimate interest.
                </li>
                <li>
                  <strong>Portability</strong> — your data in a structured,
                  machine-readable format.
                </li>
                <li>
                  <strong>Withdraw consent</strong> — for anything we do on the
                  basis of consent, at any time.
                </li>
                <li>
                  <strong>Not to be subject to solely automated
                  decision-making</strong> that significantly affects you. We do
                  not currently make any such decisions.
                </li>
                <li>
                  <strong>Complain</strong> — to us, and to a supervisory
                  authority. In Indonesia that is the authority designated under
                  UU PDP; in the EU, your national data protection authority.
                </li>
              </ul>
            </>
          ),
        },
        {
          id: "security",
          heading: "How we protect it",
          body: (
            <>
              <p>
                Passwords are stored only as salted hashes and are never
                readable by us. Sessions use an HTTP-only, first-party cookie,
                marked <code>Secure</code> in production, that expires after two
                hours of inactivity. Traffic runs over TLS. Access to invitations,
                templates and media is enforced per space on the server, not in
                the browser.
              </p>
              <p>
                The <Link href="/security">Security</Link> page describes our
                controls in more detail and tells you how to report a
                vulnerability.
              </p>
              <p>
                If a breach creates a risk to you, we will notify you and the
                relevant authority within <strong>3 × 24 hours</strong> of
                becoming aware of it, as UU PDP Art. 46 requires — and within 72
                hours where the GDPR applies.
              </p>
            </>
          ),
        },
        {
          id: "children",
          heading: "Children",
          body: (
            <>
              <p>
                Undangon is not for children. You must be at least{" "}
                <strong>18</strong>, or old enough to enter a contract where you
                live with your guardian&apos;s consent, to hold an account. UU
                PDP Art. 25 requires a parent or guardian&apos;s consent for
                processing a child&apos;s data; we do not knowingly collect it.
                If you believe a child has given us personal data, write to{" "}
                <a href={`mailto:${PRIVACY_EMAIL}`}>{PRIVACY_EMAIL}</a> and we
                will remove it.
              </p>
            </>
          ),
        },
        {
          id: "changes",
          heading: "Changes to this policy",
          body: (
            <>
              <p>
                When this policy changes we update the effective date at the top.
                For a change that materially affects your rights we will give{" "}
                <strong>30 days&apos; notice</strong> by email or in the app
                before it takes effect, and where the law requires consent we
                will ask for it rather than assume it.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}
