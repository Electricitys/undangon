import type { Plugin } from "grapesjs";
import type { Plugin as EditorPlugin } from "@repo/editor/types/plugin";

type RsvpBlockOptions = {
  category?: string;
};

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
 * Four behaviours are load-bearing:
 *
 * 1. **Preview never writes.** The script reads `data-env` off the render
 *    wrapper. A designer clicking "Hadir" while proofreading must not record an
 *    RSVP against a real guest.
 * 2. **No guest, no form.** Without `?to=<code>` there is nobody to answer for,
 *    so the block shows a short explanatory line instead of a form that could
 *    only fail. This is the common case — hosts also share one plain link.
 * 3. **The answer is echoed back.** A guest who already answered sees their
 *    answer, because "did that work?" on a phone with two bars is the single most
 *    common reason somebody submits an RSVP four times.
 * 4. **Every state is reachable on the canvas.** A form that only exists once a
 *    real guest opens a real link is a form nobody can style. The `previewState`
 *    trait paints one state at a time in the editor — form, answered, sent, or
 *    no-guest — so each element is visible, selectable and stylable. The trait is
 *    **editor-only**: production is driven by the guest's actual record, and no
 *    property on the block can change what a guest sees.
 */
export const GjsPluginRsvpBlock: Plugin<RsvpBlockOptions> = (editor, config) => {
  const { category = "Seragam" } = config;

  editor.Components.addType("srg-comp-rsvp-1", {
    model: {
      defaults: {
        name: "RSVP",
        script,
        "script-props": [
          "successMessage",
          "requirePartySize",
          "showQr",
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
        components: [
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
                  {
                    tagName: "label",
                    name: "Message",
                    attributes: { class: "flex flex-col gap-1 text-sm" },
                    components: [
                      {
                        tagName: "span",
                        type: "text",
                        components: [{ type: "textnode", content: "Ucapan (opsional)" }],
                      },
                      {
                        tagName: "textarea",
                        attributes: {
                          "data-rsvp": "message",
                          rows: "3",
                          class: "px-3 py-2 rounded-lg border",
                        },
                      },
                    ],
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
        ],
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
              { id: "none", name: "Opened without a personal link" },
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
  const partyWrap = part("party");
  const partyInput = part("party-size") as HTMLInputElement | null;
  const messageInput = part("message") as HTMLTextAreaElement | null;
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

  /** Reflects the chosen answer, and hides the party size when it makes no sense. */
  const setChoice = (value: string) => {
    root.querySelectorAll<HTMLElement>('[data-rsvp="choice"]').forEach((btn) => {
      const on = btn.getAttribute("data-rsvp-value") === value;
      btn.setAttribute("data-selected", on ? "true" : "false");
      btn.setAttribute("aria-pressed", on ? "true" : "false");
    });
    if (!partyWrap) return;
    partyWrap.hidden =
      props.requirePartySize === false || value === "not_attending";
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

  const slugFromPath = () =>
    ((win && win.location.pathname) || "").split("/").filter(Boolean).pop() || "";

  // ── Editor: paint one state, deterministically and offline ────────────────
  //
  // No listeners, no fetch, no writes. The point is only that every element the
  // designer needs to style is on screen and selectable, which is impossible when
  // the real state depends on a guest opening a real link.
  if (env === "editor") {
    const state = props.previewState || "form";

    // Matches `SAMPLE_GUEST` in `@repo/editor/guest-fields`, so the canvas is
    // consistent with what a bound `guest.values.greeting` renders. Inlined
    // because a serialized script cannot reach an imported binding.
    if (greeting) greeting.textContent = "Bapak/Ibu Nama Tamu";
    if (partyInput) partyInput.value = state === "answered" ? "2" : "1";
    if (messageInput) {
      messageInput.value =
        state === "answered" ? "Selamat menempuh hidup baru!" : "";
    }

    // A real QR of a made-up code. The route is stateless, so this is a genuine
    // production-shaped image rather than a grey box — which is the only way to
    // judge its size and contrast against the design around it.
    setQr(state === "none" ? "" : origin + "/i/contoh/qr/contohkode");

    if (state === "none") {
      setFormVisible(false);
      setChoice("");
      say("Buka undangan ini dari tautan pribadi Anda untuk konfirmasi kehadiran.");
      return;
    }

    setFormVisible(true);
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

  if (!guestCode) {
    // Not an error: most views of a published invitation are the plain link.
    setFormVisible(false);
    setQr("");
    say("Buka undangan ini dari tautan pribadi Anda untuk konfirmasi kehadiran.");
    return;
  }

  // Guard against the script running twice on the same element — GrapesJS
  // re-runs it on every re-render, and a second binding would double-submit.
  const bound = root as HTMLElement & { __srgRsvpBound?: boolean };
  if (bound.__srgRsvpBound) return;
  bound.__srgRsvpBound = true;

  // The guest's own QR, for the door. Served by a stateless route that encodes
  // the slug and code from its own path — it makes no database call, so a wrong
  // code renders a valid QR that simply resolves to nothing rather than
  // confirming which codes exist.
  const slug = slugFromPath();
  if (slug) {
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

  // Show the guest what they already answered. Re-submitting because the first
  // attempt gave no visible feedback is the commonest way an RSVP gets sent four
  // times from a phone with two bars.
  const preload = async () => {
    try {
      if (!slug) return;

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
        if (messageInput && guest.rsvp.message) {
          messageInput.value = guest.rsvp.message;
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

    // Preview may show real, published pages, and a designer proofreading must
    // not record an answer against a real guest. Same `data-env` guard the cover
    // block uses to decide whether its editor-only trait applies.
    if (env === "preview") {
      say("Pratinjau: konfirmasi tidak dikirim.");
      return;
    }

    const button = submit as HTMLButtonElement;
    button.disabled = true;
    say("Mengirim…");

    try {
      const res = await fetch(
        `/api/invitations/rsvp/${encodeURIComponent(guestCode)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            status: choice,
            partySize: partyInput ? Number(partyInput.value) : undefined,
            message: messageInput?.value || undefined,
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
    } catch {
      say("Gagal mengirim. Periksa koneksi Anda dan coba lagi.");
    } finally {
      button.disabled = false;
    }
  });

  paint();
  void preload();
};
