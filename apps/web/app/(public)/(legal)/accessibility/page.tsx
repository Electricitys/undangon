import Link from "next/link";
import {
  LegalPageShell,
  legalMetadata,
} from "@/components/pages/legal/legal-page-shell";
import {
  CONTACT_EMAIL,
  LEGAL_EFFECTIVE_DATE,
} from "@/components/pages/legal/legal-meta";

export const metadata = legalMetadata("accessibility");

export default function AccessibilityPage() {
  return (
    <LegalPageShell
      slug="accessibility"
      intro={
        <>
          <p>
            An invitation that a guest cannot read is a failed invitation. That
            makes accessibility a product concern here, not just a compliance
            one — and it has two halves: the Undangon app that creators use, and
            the <strong>published invitations</strong> that their guests open.
          </p>
          <p>
            Our target for both is <strong>WCAG 2.2 Level AA</strong>, the
            standard referenced by EN 301 549 in Europe and by accessibility
            law in most other jurisdictions. We state below where we currently
            fall short of it, because a conformance claim without a known-gaps
            section is not worth much.
          </p>
        </>
      }
      sections={[
        {
          id: "status",
          heading: "Current conformance status",
          body: (
            <>
              <p>
                <strong>Partially conformant</strong> with WCAG 2.2 Level AA.
                Some parts of the service do not yet fully meet the standard;
                they are listed in section 4.
              </p>
              <p>
                This statement was last reviewed on {LEGAL_EFFECTIVE_DATE} and
                is based on our own assessment. It has not yet been verified by
                an independent audit.
              </p>
            </>
          ),
        },
        {
          id: "app",
          heading: "The Undangon app",
          body: (
            <>
              <p>
                The application interface is built on an accessible component
                library, which gives us a solid baseline:
              </p>
              <ul>
                <li>
                  Dialogs, menus, tabs and form controls carry correct roles and
                  labels and are operable from the keyboard.
                </li>
                <li>Focus is visible and follows a logical order.</li>
                <li>
                  Colour is not the only way information is conveyed, and text
                  meets AA contrast against its background.
                </li>
                <li>
                  Interfaces reflow to small screens without horizontal
                  scrolling, and respect the operating system&apos;s light and
                  dark preference.
                </li>
              </ul>
            </>
          ),
        },
        {
          id: "published",
          heading: "Published invitations",
          body: (
            <>
              <p>
                A published invitation is a page its creator designed, so its
                accessibility depends partly on their choices. What Undangon
                does structurally:
              </p>
              <ul>
                <li>
                  Pages render server-side as real HTML, so a screen reader gets
                  content without waiting for scripts.
                </li>
                <li>
                  Uploaded images require alternative text — the upload form
                  will not accept an image without it.
                </li>
                <li>
                  Background audio never plays until the visitor chooses to
                  start it, which is a WCAG 1.4.2 requirement and also basic
                  courtesy.
                </li>
                <li>Text is real text, not baked into an image.</li>
              </ul>
              <p>
                <strong>If you are designing an invitation</strong>, three
                choices matter more than anything else: keep strong contrast
                between your text and its background, do not set body text
                smaller than 16px, and write real alternative text for
                photographs rather than accepting a filename.
              </p>
            </>
          ),
        },
        {
          id: "gaps",
          heading: "Known gaps",
          body: (
            <>
              <p>Stated plainly, with what we intend to do about each:</p>
              <ul>
                <li>
                  <strong>The visual editor canvas.</strong> Drag-and-drop
                  layout editing is not currently operable by keyboard alone,
                  and the canvas is not usefully exposed to screen readers. This
                  is the largest gap. Our answer for now is the{" "}
                  <em>Content form</em> — a plain, fully accessible form of the
                  fields a designer declared, which lets a customer complete an
                  invitation end to end without touching the canvas.
                </li>
                <li>
                  <strong>Designer-authored templates.</strong> We cannot
                  guarantee the contrast or text size choices made inside a
                  template. We plan to add an accessibility check in the editor
                  that warns an author before they publish.
                </li>
                <li>
                  <strong>No independent audit yet.</strong> Our conformance
                  claim rests on self-assessment.
                </li>
                <li>
                  <strong>Motion.</strong> Animations added to an invitation
                  respect the <code>prefers-reduced-motion</code> setting: with
                  it on, nothing animates and every element is shown at once.
                  That includes illustrated animations, which are replaced by a
                  still frame — the animation player is not even downloaded.
                  Individual CSS transitions a designer writes by hand are not
                  yet covered.
                </li>
              </ul>
            </>
          ),
        },
        {
          id: "compatibility",
          heading: "Compatibility",
          body: (
            <>
              <p>
                Undangon is designed to work with current versions of Chrome,
                Edge, Firefox and Safari, together with the screen readers
                commonly paired with them — NVDA and JAWS on Windows, VoiceOver
                on macOS and iOS, TalkBack on Android. Older browsers may work
                but are not tested.
              </p>
            </>
          ),
        },
        {
          id: "feedback",
          heading: "Tell us when we get it wrong",
          body: (
            <>
              <p>
                If something on Undangon is difficult or impossible for you to
                use, email{" "}
                <a href={`mailto:${CONTACT_EMAIL}?subject=Accessibility`}>
                  {CONTACT_EMAIL}
                </a>{" "}
                with the page and what happened. Reports like these are the
                fastest route to a fix — please do not assume we already know.
              </p>
              <ul>
                <li>We acknowledge within 3 business days.</li>
                <li>
                  We aim to resolve, or give you a dated plan, within 20
                  business days.
                </li>
                <li>
                  If a fix will take longer, we will offer a way to get what you
                  needed in the meantime.
                </li>
              </ul>
              <p>
                Accessibility problems that also touch your privacy or your
                rights over your data are covered by the{" "}
                <Link href="/privacy-policy">Privacy Policy</Link>.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}
