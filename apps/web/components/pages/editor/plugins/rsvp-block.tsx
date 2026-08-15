import type { Plugin } from "grapesjs";
import type { Plugin as EditorPlugin } from "@repo/editor/types/plugin";
import {
  BLOCK_CATEGORY_SECTIONS,
  lockDefinitions,
  SRG_GROUP_PROP,
} from "@repo/editor/blocks";

/** The two answer buttons, which differ only by value and label. */
const choice = (value: string, label: string) => ({
  tagName: "button",
  type: "text",
  name: label,
  attributes: {
    type: "button",
    "data-rsvp": "choice",
    "data-rsvp-value": value,
    class: "flex-1 px-3 py-2 rounded-lg border text-sm",
  },
  components: [{ type: "textnode", content: label }],
});

/**
 * The RSVP form, as a block a designer places and styles.
 *
 * Built the same way as the cover block — `Components.addType` with a serialized
 * `script` — because that is the only mechanism GrapesJS gives for behaviour that
 * survives a headless render. The block ships as ordinary markup the designer can
 * restyle freely; the script finds its parts by `data-rsvp` attribute rather than
 * by class or structure, so restyling, reordering or rewriting the labels cannot
 * break it.
 *
 * ## This is the only block that asks about attendance
 *
 * The Wishes block used to ask too, under the heading *"Konfirmasi kehadiran"* —
 * the same words as the `<h3>` below. Two blocks on one page meant a guest answered
 * the same question twice, into two tables, meaning two different things. Wishes is
 * messages now; attendance is here.
 *
 * ## Two write paths, chosen by whether the reader holds a code
 *
 * | Reader | Posts to | Lands on | Countable? |
 * |---|---|---|---|
 * | has `?to=<code>` | `/invitations/rsvp/:code` | `guests.rsvp` | **yes** — seats, catering, check-in |
 * | no code | `/invitations/public/:slug/wishes` | a `wishes` row, no message | no — self-declared |
 *
 * The code-less path exists because this block used to hide its form entirely
 * without a code, and a free team has `maxGuests: 0` — no guests, no codes — so a
 * free invitation could not ask the one question every invitation asks.
 *
 * **The two vocabularies are not interchangeable, and both appear in this file.**
 * `guests.rsvp.status` and `wishes.attendance` are separate Postgres enums in
 * separate modules, deliberately (`Wishes/statuses.ts` says why). They happen to
 * share the strings `attending` / `not_attending`, which is what lets one pair of
 * buttons serve both — but an anonymous form must never move a number somebody
 * caters against, so the endpoint is chosen by the presence of a capability and
 * never by a trait. Each `fetch` below names the table it reaches.
 *
 * ## Five behaviours are load-bearing
 *
 * 1. **Preview never writes.** The script reads `data-env` off the render
 *    wrapper. A designer clicking "Hadir" while proofreading must not record an
 *    RSVP against a real guest — on either path.
 * 2. **No guest still means a form**, plus a name field and a honeypot, unless the
 *    host turns `allowPublicRsvp` off. Party size and the check-in QR are hidden:
 *    there are no `seats` to clamp a number against and no code to put in a QR.
 * 3. **The answer is echoed back.** A guest who already answered sees their
 *    answer, because "did that work?" on a phone with two bars is the single most
 *    common reason somebody submits an RSVP four times. Only the coded path can do
 *    this — an anonymous answer has nothing to look itself up by.
 * 4. **Every state is reachable on the canvas.** A form that only exists once a
 *    real guest opens a real link is a form nobody can style. The `previewState`
 *    trait paints one state at a time in the editor — form, answered, sent, public,
 *    or closed — so each element is visible, selectable and stylable. The trait is
 *    **editor-only**: production is driven by the guest's actual record, and no
 *    property on the block can change what a guest sees.
 * 5. **Parts are found by `data-rsvp` attribute**, never by class or structure, so
 *    restyling, reordering or rewriting the labels cannot break the script.
 */
export const GjsPluginRsvpBlock: Plugin = (editor) => {
  const category = BLOCK_CATEGORY_SECTIONS;

  editor.Components.addType("srg-comp-rsvp-1", {
    model: {
      defaults: {
        name: "RSVP",
        [SRG_GROUP_PROP]: true,
        script,
        "script-props": [
          "successMessage",
          "requirePartySize",
          "showQr",
          "allowPublicRsvp",
          "previewState",
        ],
        attributes: { class: ["srg-rsvp", "w-full", "max-w-sm", "mx-auto", "p-4"] },
        // **Component definitions, not an HTML string.** GrapesJS parses a
        // string `components` lazily, through `ParserHtml` → `DOMParser` — which
        // does not exist in Node. That makes an HTML-string block render fine in
        // the editor and throw a 500 on the published page, but *only once the
        // block is actually placed*, because nothing parses a type that is never
        // instantiated. Definitions skip the parser entirely and behave
        // identically on all three surfaces.
        components: lockDefinitions([
          {
            tagName: "div",
            name: "Container",
            attributes: { class: "flex flex-col gap-3" },
            components: [
              {
                tagName: "div",
                name: "Heading",
                components: [
                  {
                    tagName: "h3",
                    type: "text",
                    attributes: { class: "text-lg font-semibold" },
                    components: [{ type: "textnode", content: "Konfirmasi Kehadiran" }],
                  },
                  {
                    tagName: "p",
                    type: "text",
                    attributes: { "data-rsvp": "greeting", class: "text-sm opacity-70" },
                  },
                ],
              },
              {
                tagName: "div",
                name: "Form",
                attributes: { "data-rsvp": "form", class: "flex flex-col gap-3" },
                components: [
                  {
                    /**
                     * Only shown to a reader with **no** `?to=` code. A named guest
                     * arrives already identified — the greeting above says who they
                     * are — so asking again would be a worse form and a chance to
                     * answer under the wrong name.
                     */
                    tagName: "label",
                    name: "Name",
                    attributes: {
                      "data-rsvp": "name",
                      class: "flex flex-col gap-1 text-sm",
                      hidden: "true",
                    },
                    components: [
                      {
                        tagName: "span",
                        type: "text",
                        components: [{ type: "textnode", content: "Nama Anda" }],
                      },
                      {
                        tagName: "input",
                        attributes: {
                          "data-rsvp": "name-input",
                          type: "text",
                          maxlength: "60",
                          placeholder: "Nama lengkap",
                          class: "px-3 py-2 rounded-lg border",
                        },
                      },
                    ],
                  },
                  {
                    tagName: "div",
                    name: "Choices",
                    attributes: { class: "flex gap-2" },
                    components: [
                      choice("attending", "Hadir"),
                      choice("not_attending", "Tidak Hadir"),
                    ],
                  },
                  {
                    tagName: "label",
                    name: "Party size",
                    attributes: {
                      "data-rsvp": "party",
                      class: "flex flex-col gap-1 text-sm",
                    },
                    components: [
                      {
                        tagName: "span",
                        type: "text",
                        components: [{ type: "textnode", content: "Jumlah yang hadir" }],
                      },
                      {
                        tagName: "input",
                        attributes: {
                          "data-rsvp": "party-size",
                          type: "number",
                          min: "0",
                          value: "1",
                          class: "px-3 py-2 rounded-lg border",
                        },
                      },
                    ],
                  },
                  // There was an "Ucapan (opsional)" textarea here. It is gone:
                  // messages now belong on the Wishes block, which is public,
                  // free, and readable by the people they were written for. The
                  // private one was collected under a label that meant the same
                  // word and was never shown to anybody — not even the host.
                  {
                    /**
                     * The honeypot, for the code-less path only — that request has
                     * no capability in front of it, so it needs the same guard the
                     * wishes wall carries.
                     *
                     * Named `website` because that is what a bot filling every
                     * field expects to find; a field called `honeypot` would be
                     * skipped. Hidden with inline styles rather than a class, so a
                     * designer purging unused CSS cannot reveal it.
                     */
                    tagName: "input",
                    name: "Do not fill",
                    attributes: {
                      "data-rsvp": "website",
                      type: "text",
                      tabindex: "-1",
                      autocomplete: "off",
                      "aria-hidden": "true",
                      style:
                        "position:absolute;left:-9999px;width:1px;height:1px;opacity:0;",
                    },
                  },
                  {
                    tagName: "button",
                    type: "text",
                    name: "Submit",
                    attributes: {
                      type: "button",
                      "data-rsvp": "submit",
                      class:
                        "px-3 py-2 rounded-lg text-sm font-semibold bg-black text-white",
                    },
                    components: [{ type: "textnode", content: "Kirim" }],
                  },
                ],
              },
              {
                tagName: "p",
                type: "text",
                attributes: { "data-rsvp": "status", class: "text-sm", hidden: "true" },
              },
              {
                tagName: "div",
                name: "QR",
                attributes: {
                  "data-rsvp": "qr",
                  class: "flex flex-col items-center gap-1 pt-2",
                  hidden: "true",
                },
                components: [
                  {
                    tagName: "img",
                    attributes: {
                      "data-rsvp": "qr-image",
                      alt: "QR check-in",
                      class: "w-32 h-32",
                    },
                  },
                  {
                    tagName: "span",
                    type: "text",
                    attributes: { class: "text-xs opacity-70" },
                    components: [
                      { type: "textnode", content: "Tunjukkan QR ini di lokasi acara" },
                    ],
                  },
                ],
              },
            ],
          },
        ]),
        traits: [
          "name",
          {
            type: "text",
            name: "successMessage",
            label: "Success message",
            changeProp: true,
            default: "Terima kasih, konfirmasi Anda sudah kami terima.",
          },
          {
            type: "checkbox",
            name: "requirePartySize",
            label: "Ask how many are coming",
            changeProp: true,
            default: true,
          },
          {
            type: "checkbox",
            name: "showQr",
            label: "Show check-in QR",
            changeProp: true,
            default: true,
          },
          {
            /**
             * Whether a reader **without** a personal link may answer at all.
             *
             * On by default, because that is the only way a free-plan invitation can
             * ask about attendance: no saved guest list means no codes, so every
             * reader takes the code-less path. A host running a strict list — seats
             * counted, catering booked — can turn it off and go back to "open this
             * from your personal link".
             */
            type: "checkbox",
            name: "allowPublicRsvp",
            label: "Let guests without a personal link answer",
            changeProp: true,
            default: true,
          },
          {
            // Editor-only. Every option below is a state a real guest can land
            // in; picking one paints it on the canvas so its elements can be
            // selected and styled. It has no effect in preview or production —
            // see the `env === "editor"` branch in the script.
            type: "select",
            name: "previewState",
            label: "Preview state (editor only)",
            changeProp: true,
            default: "form",
            options: [
              { id: "form", name: "Form — not answered yet" },
              { id: "answered", name: "Form — already answered" },
              { id: "sent", name: "Just submitted" },
              { id: "public", name: "No personal link — public form" },
              { id: "closed", name: "No personal link — answering off" },
            ],
          },
        ],
      },
    },
  });

  editor.BlockManager.add("srg-rsvp-1", {
    category,
    activate: true,
    select: true,
    label: "RSVP",
    media: `<svg viewBox="0 0 24 24"><path fill="currentColor" d="M20 4H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2Zm0 4.4-8 4.6-8-4.6V6l8 4.6L20 6v2.4Z"/></svg>`,
    content: { type: "srg-comp-rsvp-1" },
  });
};

/**
 * RSVP block as an Undangon {@link EditorPlugin}. Runs on all three surfaces so
 * the block appears in the editor panel *and* its script wires up in the headless
 * preview/production render — the same `environments` reasoning as the cover
 * block. Registered through `UNDANGON_RUNTIME_PLUGINS`.
 */
export const PluginRsvpBlock: EditorPlugin = {
  name: "rsvp-block",
  label: "RSVP Block",
  plugin: GjsPluginRsvpBlock,
  environments: ["editor", "preview", "production"],
};

const script = function (
  this: HTMLElement,
  props: {
    successMessage?: string;
    requirePartySize?: boolean;
    showQr?: boolean;
    allowPublicRsvp?: boolean;
    previewState?: string;
  },
) {
  const root = this;
  const doc = root.ownerDocument;
  const win = doc.defaultView;

  const part = (name: string) =>
    root.querySelector<HTMLElement>(`[data-rsvp="${name}"]`);

  const form = part("form");
  const status = part("status");
  const greeting = part("greeting");
  const nameWrap = part("name");
  const nameInput = part("name-input") as HTMLInputElement | null;
  const honeypot = part("website") as HTMLInputElement | null;
  const partyWrap = part("party");
  const partyInput = part("party-size") as HTMLInputElement | null;
  const submit = part("submit");
  const qrWrap = part("qr");
  const qrImage = part("qr-image") as HTMLImageElement | null;

  const wrapper = doc.querySelector("[data-env]");
  /**
   * No `[data-env]` in the document means **the editor canvas**: that attribute
   * is stamped by `renderPublicProject`, which only runs for preview and
   * production.
   *
   * This used to fall back to `"production"`, and that single default is why the
   * canvas showed the "open this from your personal link" notice instead of the
   * form — there is no guest code in the editor, so the block took the branch a
   * plain-link visitor takes, and every input stayed hidden and unstylable.
   */
  const env = wrapper ? wrapper.getAttribute("data-env") || "production" : "editor";
  // The code the page was addressed with. Stamped on the render wrapper by
  // `renderPublicProject`, because a serialized block has no props to receive it.
  const guestCode = wrapper ? wrapper.getAttribute("data-guest-code") || "" : "";

  /**
   * The page origin, resolved so it also works on the canvas.
   *
   * GrapesJS renders into an iframe with no `src`, so its document URL is
   * `about:blank` and a *relative* image URL resolves to nothing. Falling back to
   * the parent window's origin gives the canvas an absolute URL; in preview and
   * production `win.parent === win`, so the same expression is correct there.
   */
  const origin = (function () {
    try {
      const own = win && win.location.origin;
      if (own && own !== "null") return own;
      return win && win.parent ? win.parent.location.origin : "";
    } catch (err) {
      return "";
    }
  })();

  const say = (text: string) => {
    if (!status) return;
    status.textContent = text;
    status.hidden = !text;
  };

  const setFormVisible = (on: boolean) => {
    if (form) form.hidden = !on;
  };

  /**
   * Shows the name field, for the code-less path only.
   *
   * A guest arriving on a personal link is already named by the greeting, so asking
   * again would only invite them to answer as somebody else.
   */
  const setNameVisible = (on: boolean) => {
    if (nameWrap) nameWrap.hidden = !on;
  };

  /**
   * Party size is off for the whole render, regardless of the answer picked.
   *
   * Set for the code-less path, where there is no `seats` value to clamp a number
   * against and nothing that counts it. It has to live out here rather than as a
   * one-off `partyWrap.hidden = true`, because `setChoice` below recomputes that
   * property on **every** click — so a plain assignment would be undone the moment
   * somebody pressed "Hadir".
   */
  let partySuppressed = false;

  /** Reflects the chosen answer, and hides the party size when it makes no sense. */
  const setChoice = (value: string) => {
    root.querySelectorAll<HTMLElement>('[data-rsvp="choice"]').forEach((btn) => {
      const on = btn.getAttribute("data-rsvp-value") === value;
      btn.setAttribute("data-selected", on ? "true" : "false");
      btn.setAttribute("aria-pressed", on ? "true" : "false");
    });
    if (!partyWrap) return;
    partyWrap.hidden =
      partySuppressed ||
      props.requirePartySize === false ||
      value === "not_attending";
  };

  const setQr = (src: string) => {
    if (!qrWrap || !qrImage) return;
    if (!src || props.showQr === false) {
      qrWrap.hidden = true;
      return;
    }
    qrImage.src = src;
    qrWrap.hidden = false;
  };

  /**
   * The invitation's slug, located by its `/i/` segment.
   *
   * **Not the last path segment**, which is what this used to be: on
   * `/i/<slug>/preview` — where a host proofreads — that returns `"preview"`, so every
   * request built from it silently 404s. Mirrors `canonicalInvitationUrl` in
   * `@repo/editor/plugins/Share`; a serialized script cannot import, so it is a copy.
   */
  const slugFromPath = () => {
    const parts = ((win && win.location.pathname) || "").split("/").filter(Boolean);
    const marker = parts.indexOf("i");
    return (marker >= 0 ? parts[marker + 1] : parts[parts.length - 1]) || "";
  };

  // ── Editor: paint one state, deterministically and offline ────────────────
  //
  // No listeners, no fetch, no writes. The point is only that every element the
  // designer needs to style is on screen and selectable, which is impossible when
  // the real state depends on a guest opening a real link.
  if (env === "editor") {
    const state = props.previewState || "form";
    // The two states a reader with no `?to=` code can land in. `public` used to be
    // called `none`, back when "no code" only ever meant "no form".
    const codeless = state === "public" || state === "closed";

    // Matches `SAMPLE_GUEST` in `@repo/editor/guest-fields`, so the canvas is
    // consistent with what a bound `guest.values.greeting` renders. Inlined
    // because a serialized script cannot reach an imported binding.
    if (greeting) greeting.textContent = codeless ? "" : "Bapak/Ibu Nama Tamu";
    if (partyInput) partyInput.value = state === "answered" ? "2" : "1";

    // A real QR of a made-up code. The route is stateless, so this is a genuine
    // production-shaped image rather than a grey box — which is the only way to
    // judge its size and contrast against the design around it. There is no QR
    // without a code, so the code-less states paint none.
    setQr(codeless ? "" : origin + "/i/contoh/qr/contohkode");

    if (state === "closed") {
      setFormVisible(false);
      setNameVisible(false);
      setChoice("");
      say("Buka undangan ini dari tautan pribadi Anda untuk konfirmasi kehadiran.");
      return;
    }

    setFormVisible(true);
    // The name field and party size swap places with the code: a stranger is asked
    // who they are, a named guest is asked how many are coming.
    setNameVisible(codeless);
    partySuppressed = codeless;
    setChoice(state === "answered" ? "attending" : "");
    say(
      state === "answered"
        ? "Anda sudah konfirmasi. Anda masih bisa mengubahnya."
        : state === "sent"
          ? props.successMessage ||
            "Terima kasih, konfirmasi Anda sudah kami terima."
          : "",
    );
    return;
  }

  if (partyWrap && props.requirePartySize === false) partyWrap.hidden = true;

  /**
   * No code. Most views of a published invitation are the plain shared link, and
   * on a free plan *every* view is — `maxGuests: 0` means there are no codes to
   * hand out.
   *
   * So unless the host has turned it off, this becomes a public form: name plus
   * Hadir/Tidak Hadir, posted to the wishes endpoint. No party size (there are no
   * `seats` to clamp against) and no QR (there is no code to encode).
   */
  const publicMode = !guestCode;
  const slug = slugFromPath();

  if (publicMode) {
    setQr("");

    /**
     * `allowPublicRsvp` off, or no slug to post to. The second is not a state a real
     * page reaches — `/i/<slug>` always has one — but a form whose submit could only
     * fail is worse than the notice, so both take the same branch.
     */
    if (props.allowPublicRsvp === false || !slug) {
      setFormVisible(false);
      setNameVisible(false);
      say("Buka undangan ini dari tautan pribadi Anda untuk konfirmasi kehadiran.");
      return;
    }

    setFormVisible(true);
    setNameVisible(true);
    partySuppressed = true;
    // Nobody to address: the greeting is filled from the guest record, and there
    // isn't one. Left empty rather than given a generic salutation, which would
    // read as a failed personalisation.
    if (greeting) greeting.textContent = "";
  }

  // Guard against the script running twice on the same element — GrapesJS
  // re-runs it on every re-render, and a second binding would double-submit.
  const bound = root as HTMLElement & { __srgRsvpBound?: boolean };
  if (bound.__srgRsvpBound) return;
  bound.__srgRsvpBound = true;

  // The guest's own QR, for the door. Served by a stateless route that encodes
  // the slug and code from its own path — it makes no database call, so a wrong
  // code renders a valid QR that simply resolves to nothing rather than
  // confirming which codes exist. Nothing to encode without a code.
  if (slug && !publicMode) {
    setQr(
      `/i/${encodeURIComponent(slug)}/qr/${encodeURIComponent(guestCode)}`,
    );
  }

  let choice = "";

  const paint = () => setChoice(choice);

  root.querySelectorAll<HTMLElement>('[data-rsvp="choice"]').forEach((btn) => {
    btn.addEventListener("click", () => {
      choice = btn.getAttribute("data-rsvp-value") ?? "";
      paint();
    });
  });

  /**
   * Show the guest what they already answered. Re-submitting because the first
   * attempt gave no visible feedback is the commonest way an RSVP gets sent four
   * times from a phone with two bars.
   *
   * Coded path only. An anonymous answer has no handle to look itself up by — and
   * giving one would mean a route that reports what a typed name has said, which is
   * a lookup on other people's answers.
   */
  const preload = async () => {
    try {
      if (!slug || publicMode) return;

      const res = await fetch(
        `/api/invitations/public/${encodeURIComponent(slug)}/guest/${encodeURIComponent(guestCode)}`,
      );
      if (!res.ok) return;

      const guest = await res.json();
      if (greeting && guest?.name) {
        greeting.textContent = [guest.salutation, guest.name]
          .filter(Boolean)
          .join(" ");
      }
      if (partyInput && guest?.seats) partyInput.max = String(guest.seats);

      const already = guest?.rsvp?.status;
      if (already && already !== "pending") {
        choice = already;
        paint();
        if (partyInput && guest.rsvp.partySize != null) {
          partyInput.value = String(guest.rsvp.partySize);
        }
        say("Anda sudah konfirmasi. Anda masih bisa mengubahnya.");
      }
    } catch {
      // A failed preload costs a greeting, not the form. Stay silent.
    }
  };

  submit?.addEventListener("click", async () => {
    if (!choice) {
      say("Pilih Hadir atau Tidak Hadir terlebih dahulu.");
      return;
    }

    const typedName = nameInput ? nameInput.value.trim() : "";
    if (publicMode && !typedName) {
      say("Isi nama Anda terlebih dahulu.");
      return;
    }

    // Preview may show real, published pages, and a designer proofreading must
    // not record an answer against a real guest. Same `data-env` guard the cover
    // block uses to decide whether its editor-only trait applies. Covers both
    // paths — a preview click must not write a row either.
    if (env === "preview") {
      say("Pratinjau: konfirmasi tidak dikirim.");
      return;
    }

    const button = submit as HTMLButtonElement;
    button.disabled = true;
    say("Mengirim…");

    try {
      /**
       * Two endpoints, and which one is used is decided by whether this reader
       * holds a capability — never by a trait or a prop.
       *
       * - **With a code** → `guests.rsvp`. Countable: it moves `attendingHeads`,
       *   drives catering, and feeds check-in. `partySize` is clamped to the
       *   guest's `seats` server-side.
       * - **Without one** → a `wishes` row with no message. Self-declared, never
       *   totalled, filtered off the public wall. Carries the honeypot, because
       *   this is the request with nothing unguessable in front of it.
       *
       * The two `attendance` vocabularies are separate enums that happen to share
       * the strings `attending` and `not_attending` — which is why one pair of
       * buttons can feed both. See `Wishes/statuses.ts` for why they stay separate.
       */
      const res = publicMode
        ? await fetch(
            `/api/invitations/public/${encodeURIComponent(slug)}/wishes`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                name: typedName,
                attendance: choice,
                website: honeypot ? honeypot.value : undefined,
              }),
            },
          )
        : await fetch(
            `/api/invitations/rsvp/${encodeURIComponent(guestCode)}`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                status: choice,
                partySize: partyInput ? Number(partyInput.value) : undefined,
              }),
            },
          );

      if (!res.ok) {
        say(
          res.status === 429
            ? "Terlalu banyak percobaan. Coba lagi sebentar lagi."
            : "Gagal mengirim. Coba lagi.",
        );
        return;
      }

      say(props.successMessage || "Terima kasih, konfirmasi Anda sudah kami terima.");
      // Nothing to change on the coded path: the guest may revise their answer, and
      // the form keeps showing what they picked. On the public path a second submit
      // is a second row under the same typed name, so close the form behind them.
      if (publicMode) setFormVisible(false);
    } catch {
      say("Gagal mengirim. Periksa koneksi Anda dan coba lagi.");
    } finally {
      button.disabled = false;
    }
  });

  paint();
  void preload();
};
