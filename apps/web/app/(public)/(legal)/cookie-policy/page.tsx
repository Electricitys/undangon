import Link from "next/link";
import {
  LegalPageShell,
  legalMetadata,
} from "@/components/pages/legal/legal-page-shell";
import { LegalTable } from "@/components/pages/legal/legal-article";
import { PRIVACY_EMAIL } from "@/components/pages/legal/legal-meta";

export const metadata = legalMetadata("cookie-policy");

export default function CookiePolicyPage() {
  return (
    <LegalPageShell
      slug="cookie-policy"
      intro={
        <>
          <p>
            Undangon sets <strong>two cookies</strong>. Both are strictly
            necessary for the service to function, we run{" "}
            <strong>no analytics, advertising or tracking cookies</strong>, and
            we do not share cookie data with anyone.
          </p>
          <p>
            That is why you are not being asked to click through a consent
            banner. Consent is required for cookies that are not essential — UU
            PDP Art. 20 and the ePrivacy Directive Art. 5(3) both carve out the
            strictly necessary ones. If we ever add a cookie that falls outside
            that carve-out, we will ask first.
          </p>
        </>
      }
      sections={[
        {
          id: "what-we-set",
          heading: "Every cookie we set",
          body: (
            <>
              <LegalTable>
                <table>
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>Purpose</th>
                      <th>Lifetime</th>
                      <th>Type</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>
                        <code>payload-token</code>
                      </td>
                      <td>
                        Keeps you signed in. Holds a signed session token
                        identifying your account. Without it every page load
                        would send you back to the login screen.
                      </td>
                      <td>
                        2 hours, refreshed while you are active; cleared on
                        logout
                      </td>
                      <td>Strictly necessary</td>
                    </tr>
                    <tr>
                      <td>
                        <code>undangon-space</code>
                      </td>
                      <td>
                        Remembers which space (your personal space or a team)
                        you are currently working in, so the app shows the right
                        invitations and creates new ones in the right place.
                      </td>
                      <td>Until you switch space or sign out</td>
                      <td>Strictly necessary</td>
                    </tr>
                  </tbody>
                </table>
              </LegalTable>
              <p>
                Both are <strong>first-party</strong> — set by Undangon, read
                only by Undangon. The session cookie is <code>HttpOnly</code>{" "}
                (JavaScript cannot read it), <code>SameSite=Lax</code>, and
                marked <code>Secure</code> in production so it is only ever sent
                over HTTPS.
              </p>
            </>
          ),
        },
        {
          id: "what-we-dont",
          heading: "What we deliberately do not use",
          body: (
            <>
              <ul>
                <li>
                  <strong>No analytics.</strong> No Google Analytics, no
                  product-analytics SDK, no session recording.
                </li>
                <li>
                  <strong>No advertising or retargeting pixels.</strong> No
                  Meta pixel, no ad network tags.
                </li>
                <li>
                  <strong>No cross-site tracking</strong> and no data sold or
                  shared with third parties for their own purposes.
                </li>
                <li>
                  <strong>No fingerprinting</strong> or other techniques used as
                  a cookie substitute.
                </li>
              </ul>
            </>
          ),
        },
        {
          id: "storage",
          heading: "Local storage and other browser storage",
          body: (
            <>
              <p>
                The invitation editor may keep working state in your
                browser&apos;s local storage — things like which panel you had
                open, or an unsaved draft — so that a refresh does not lose your
                place. This stays on your device, is never transmitted to us as
                a tracking signal, and is cleared when you clear site data.
              </p>
            </>
          ),
        },
        {
          id: "third-party",
          heading: "Third-party content on published pages",
          body: (
            <>
              <p>
                Published invitations load web fonts, which are served through
                our own font service. Depending on the design a template author
                chose, a published page may also embed third-party content such
                as a map or a video player. Embedded third-party content can set
                its own cookies, governed by that provider&apos;s policy, not
                this one.
              </p>
              <p>Two things we do to keep that as small as possible:</p>
              <ul>
                <li>
                  A <strong>map</strong> loads nothing until the guest taps{" "}
                  <em>Tampilkan peta</em>. Simply opening an invitation that
                  contains one makes <strong>no request to Google</strong> and
                  sets none of its cookies.
                </li>
                <li>
                  A <strong>video</strong> uses YouTube&apos;s no-cookie host, so
                  no tracking cookie is set unless the guest presses play — though
                  the player frame itself is fetched from YouTube when the page
                  loads.
                </li>
              </ul>
              <p>
                Neither embed is told which invitation it is on: a map is sent no
                referrer at all, and a video is sent our origin only. A
                guest&apos;s personalised link is never disclosed to either.
              </p>
              <p>
                If you are publishing an invitation and want to avoid third-party
                content entirely, do not add a video block; a map block is safe to
                place, because it stays inert until a guest chooses to load it.
              </p>
            </>
          ),
        },
        {
          id: "control",
          heading: "Controlling cookies",
          body: (
            <>
              <p>
                Every browser lets you view, block and delete cookies in its
                settings. Blocking Undangon&apos;s cookies will sign you out and
                prevent the app from working — there is nothing to block that is
                not load-bearing.
              </p>
              <p>
                Signing out clears the session cookie. Questions go to{" "}
                <a href={`mailto:${PRIVACY_EMAIL}`}>{PRIVACY_EMAIL}</a>, and the{" "}
                <Link href="/privacy-policy">Privacy Policy</Link> covers what
                we do with the data behind them.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}
