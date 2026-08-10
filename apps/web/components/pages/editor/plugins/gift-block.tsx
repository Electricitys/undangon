import type { Plugin } from "grapesjs";
import type { Plugin as EditorPlugin } from "@repo/editor/types/plugin";
import { lockDefinitions, SRG_GROUP_PROP } from "@repo/editor/blocks";

type GiftBlockOptions = {
  category?: string;
};

/** A text-bearing node. Inline-editable on canvas, like every other label here. */
const text = (
  tagName: string,
  content: string,
  attributes: Record<string, string> = {},
  name?: string,
) => ({
  tagName,
  type: "text",
  ...(name ? { name } : {}),
  attributes,
  components: [{ type: "textnode", content }],
});

/**
 * One account card — a bank rekening or an e-wallet.
 *
 * `bank`, `number` and `holder` are seeded per card so the two the section ships
 * with are not identical placeholders a designer has to tell apart.
 */
const account = (bank: string, number: string, holder: string) => ({
  type: "srg-comp-gift-account-1",
  components: giftAccountChildren(bank, number, holder),
});

/**
 * The card's insides, locked.
 *
 * Locked *here* rather than at the two call sites — the type's `defaults` and the
 * `account()` seed helper both route through this function, and a lock applied to
 * only one of them would produce two kinds of account card that look identical
 * and behave differently.
 */
const giftAccountChildren = (
  bank = "Bank BCA",
  number = "1234567890",
  holder = "a.n. Nama Lengkap",
) => lockDefinitions([
  text("span", bank, { "data-gift-field": "bank", class: "text-sm opacity-70" }, "Bank"),
  text(
    "span",
    number,
    {
      "data-gift-field": "number",
      class: "text-lg font-semibold tracking-wide",
    },
    "Nomor",
  ),
  text(
    "span",
    holder,
    { "data-gift-field": "holder", class: "text-sm opacity-70" },
    "Atas nama",
  ),
  {
    tagName: "button",
    type: "text",
    name: "Copy button",
    attributes: {
      type: "button",
      "data-gift": "copy",
      class: "px-3 py-2 rounded-lg border text-sm self-start",
    },
    components: [{ type: "textnode", content: "Salin" }],
  },
  text(
    "span",
    "Nomor disalin",
    {
      "data-gift": "copied",
      class: "text-xs opacity-70",
      hidden: "true",
    },
    "Copied notice",
  ),
]);

/**
 * *Kado Digital* — bank and e-wallet accounts with copy-to-clipboard, plus a QRIS
 * image.
 *
 * ## Why this did not need the repeater
 *
 * The brief parked this feature behind **repeatable content fields** (§9a.2), on
 * the reading that a gift section means "N accounts" and content-field binding is
 * scalar. That is true, and it is the wrong constraint for this shape: the
 * repeater is only needed when the N comes from *customer data*. Here it comes
 * from the canvas. Each account is its own component type with its own
 * `BlockManager` entry, so a designer adds a third rekening by dragging one in —
 * GrapesJS has always been able to hold N of a component; what it cannot do is
 * hold N of a data *record*.
 *
 * The account values are therefore ordinary inline-editable text nodes rather
 * than traits. That buys three things a trait would not: each part is separately
 * styleable, each is editable by double-click like every other label in the
 * editor, and — because they are `type: "text"` — each picks up the existing
 * `content` binding trait if a designer later wants to wire one to a content
 * field.
 *
 * ## The two load-bearing behaviours
 *
 * 1. **The copy button copies what is on screen.** No hidden second source of
 *    truth to drift from the number a guest can read. `copyValue` exists only for
 *    the case where the two genuinely differ; blank means "the displayed number,
 *    with whitespace stripped", so a designer may format `1234 5678 90` freely.
 * 2. **An unconfigured QRIS renders nothing, not a broken image.** On a published
 *    page a `<img>` with no `src` is a visible defect. On the canvas it must stay
 *    visible or it could never be styled — so the hide is `env`-gated.
 */
export const GjsPluginGiftBlock: Plugin<GiftBlockOptions> = (editor, config) => {
  const { category = "Seragam" } = config;

  editor.Components.addType("srg-comp-gift-account-1", {
    model: {
      defaults: {
        name: "Rekening",
        // A group boundary in its own right: one Layers row, insides fixed — but
        // the card itself stays draggable, removable and clonable, because adding
        // a third rekening by dragging one in is the whole design.
        [SRG_GROUP_PROP]: true,
        script: accountScript,
        "script-props": ["copyValue"],
        attributes: {
          "data-gift": "account",
          class: [
            "srg-gift-account",
            "flex",
            "flex-col",
            "gap-1",
            "p-3",
            "rounded-lg",
            "border",
          ],
        },
        // Component definitions, never an HTML string: GrapesJS parses a string
        // `components` through `DOMParser`, which does not exist in Node, so a
        // string block 500s the published page the moment it is placed.
        components: giftAccountChildren(),
        traits: [
          "name",
          {
            // Optional. Blank copies the displayed number with whitespace
            // stripped, which is what lets a designer format the number for
            // reading without breaking what lands on the clipboard.
            type: "text",
            name: "copyValue",
            label: "Value to copy (optional)",
            changeProp: true,
            default: "",
          },
        ],
      },
    },
  });

  editor.Components.addType("srg-comp-gift-1", {
    model: {
      defaults: {
        name: "Kado Digital",
        [SRG_GROUP_PROP]: true,
        script,
        "script-props": ["showQris", "previewState"],
        attributes: {
          class: ["srg-gift", "w-full", "max-w-sm", "mx-auto", "p-4"],
        },
        components: lockDefinitions([
          {
            tagName: "div",
            name: "Container",
            attributes: { class: "flex flex-col gap-4" },
            components: [
              {
                tagName: "div",
                name: "Heading",
                components: [
                  text("h3", "Kado Digital", { class: "text-lg font-semibold" }),
                  text(
                    "p",
                    "Doa restu Anda sudah lebih dari cukup. Namun bila ingin memberi tanda kasih, silakan melalui:",
                    { class: "text-sm opacity-70" },
                  ),
                ],
              },
              {
                tagName: "div",
                name: "Accounts",
                attributes: {
                  "data-gift": "accounts",
                  class: "flex flex-col gap-3",
                },
                // Two, not one: a single card reads as the only option a
                // designer gets, and most invitations carry a rekening plus an
                // e-wallet. The second is seeded as a wallet to show that they
                // are the same card with different words.
                components: [
                  account("Bank BCA", "1234567890", "a.n. Nama Lengkap"),
                  account("GoPay", "081234567890", "a.n. Nama Lengkap"),
                ],
              },
              {
                tagName: "div",
                name: "QRIS",
                attributes: {
                  "data-gift": "qris",
                  class: "flex flex-col items-center gap-2 pt-2",
                },
                components: [
                  {
                    // `type: "image"` on purpose. The DataSources plugin re-adds
                    // `image` with a `src` trait flagged `canRef`, so this node
                    // gets the asset picker *and* the bind-to-content-field
                    // button with no work here.
                    type: "image",
                    name: "QRIS image",
                    attributes: {
                      "data-gift": "qris-image",
                      alt: "QRIS",
                      class: "w-48 h-48 object-contain",
                    },
                  },
                  text("span", "Pindai QRIS untuk mengirim hadiah", {
                    class: "text-xs opacity-70",
                  }),
                ],
              },
            ],
          },
        ]),
        traits: [
          "name",
          {
            type: "checkbox",
            name: "showQris",
            label: "Show QRIS",
            changeProp: true,
            default: true,
          },
          {
            // Editor-only, same convention as the RSVP and wishes blocks: paint
            // one state on the canvas so every element is selectable and
            // stylable. It has no effect in preview or production.
            type: "select",
            name: "previewState",
            label: "Preview state (editor only)",
            changeProp: true,
            default: "default",
            options: [
              { id: "default", name: "Accounts + QRIS" },
              { id: "copied", name: "Just copied" },
            ],
          },
        ],
      },
    },
  });

  editor.BlockManager.add("srg-gift-1", {
    category,
    activate: true,
    select: true,
    label: "Kado Digital",
    media: `<svg viewBox="0 0 24 24"><path fill="currentColor" d="M20 7h-1.6a3 3 0 0 0-.4-3.6 3 3 0 0 0-4.2 0L12 4.8l-1.8-1.4a3 3 0 0 0-4.2 4H4a2 2 0 0 0-2 2v2h9V7h2v4h9V9a2 2 0 0 0-2-2Zm-9.2 0H8a1 1 0 1 1 0-2c.4 0 1.6.9 2.8 2Zm5.2 0h-2.8C14.4 5.9 15.6 5 16 5a1 1 0 1 1 0 2ZM3 13v6a2 2 0 0 0 2 2h6v-8H3Zm10 8h6a2 2 0 0 0 2-2v-6h-8v8Z"/></svg>`,
    content: { type: "srg-comp-gift-1" },
  });

  editor.BlockManager.add("srg-gift-account-1", {
    category,
    activate: true,
    select: true,
    label: "Rekening",
    media: `<svg viewBox="0 0 24 24"><path fill="currentColor" d="M20 4H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2Zm0 4H4V6h16v2ZM6 12h6v2H6v-2Zm0 4h4v1.5H6V16Z"/></svg>`,
    content: { type: "srg-comp-gift-account-1" },
  });
};

/**
 * Digital gift block as an Undangon {@link EditorPlugin}. All three surfaces, so
 * the blocks appear in the editor panel *and* their scripts wire up in the
 * headless preview/production render. Registered through
 * `UNDANGON_RUNTIME_PLUGINS`.
 */
export const PluginGiftBlock: EditorPlugin = {
  name: "gift-block",
  label: "Digital Gift Block",
  plugin: GjsPluginGiftBlock,
  environments: ["editor", "preview", "production"],
};

/**
 * The section wrapper's script. Deliberately thin — the copying lives on each
 * card so a card dragged in on its own still works.
 */
const script = function (
  this: HTMLElement,
  props: { showQris?: boolean; previewState?: string },
) {
  const root = this;
  const doc = root.ownerDocument;

  const qris = root.querySelector<HTMLElement>('[data-gift="qris"]');
  const qrisImage = root.querySelector<HTMLImageElement>('[data-gift="qris-image"]');

  /**
   * No `[data-env]` in the document means **the editor canvas**: that attribute
   * is stamped by `renderPublicProject`, which only runs for preview and
   * production. Defaulting a missing wrapper to `"production"` is the bug that
   * hid the RSVP form and disabled the cover's hold-open trait — do not.
   */
  const wrapper = doc.querySelector("[data-env]");
  const env = wrapper ? wrapper.getAttribute("data-env") || "production" : "editor";

  const hidden = props.showQris === false;

  if (env === "editor") {
    // The QRIS section stays visible even with no image chosen — it cannot be
    // styled otherwise, and an empty `src` on the canvas is the normal state
    // right up until the designer picks one.
    if (qris) qris.hidden = hidden;

    const copied = props.previewState === "copied";
    root.querySelectorAll<HTMLElement>('[data-gift="copied"]').forEach((el) => {
      el.hidden = !copied;
    });
    return;
  }

  /**
   * On a rendered page an unset `<img>` is a visible defect, so an unconfigured
   * QRIS takes the whole section down with it.
   *
   * "Unconfigured" has to be read off the `src`, and the test is not emptiness:
   * GrapesJS **exports its own placeholder** for an image with no source — an
   * inline `data:image/svg+xml` of the grey mountain icon — so the attribute is
   * never blank. An uploaded QRIS is always a URL from the asset library, so a
   * `data:` source means nobody has chosen one.
   */
  const src = (qrisImage && qrisImage.getAttribute("src")) || "";
  const chosen = Boolean(src) && src.slice(0, 5) !== "data:";
  if (qris) qris.hidden = hidden || !chosen;
};

/** One card's copy button. Self-contained, so a card works wherever it sits. */
const accountScript = function (
  this: HTMLElement,
  props: { copyValue?: string },
) {
  const card = this;
  const doc = card.ownerDocument;
  const win = doc.defaultView;

  const button = card.querySelector<HTMLElement>('[data-gift="copy"]');
  const notice = card.querySelector<HTMLElement>('[data-gift="copied"]');
  const numberEl = card.querySelector<HTMLElement>('[data-gift-field="number"]');

  if (!button) return;

  // The notice is *not* hidden here even though it starts hidden — it ships with
  // `hidden` in the definition, and re-hiding it on every script run would race
  // the wrapper's `previewState`, which paints the copied state on the canvas
  // and has no defined ordering against its own children's scripts.
  //
  // The current `copyValue` is parked on the element rather than closed over,
  // because the re-entrancy guard below means a later script run — which is how
  // a trait edit arrives — never rebuilds the click handler.
  const state = card as HTMLElement & {
    __srgGiftAccountBound?: boolean;
    __srgGiftCopyValue?: string;
  };
  state.__srgGiftCopyValue = props.copyValue || "";

  // GrapesJS re-runs the script on every re-render, and a second binding would
  // fire the copy twice and stack the timeouts.
  if (state.__srgGiftAccountBound) return;
  state.__srgGiftAccountBound = true;

  let timer = 0;

  const flash = () => {
    if (!notice) return;
    notice.hidden = false;
    if (timer && win) win.clearTimeout(timer);
    if (win) {
      timer = win.setTimeout(() => {
        notice.hidden = true;
      }, 2000);
    }
  };

  /**
   * `navigator.clipboard` is unavailable outside a secure context and can be
   * refused inside the editor's `about:blank` iframe, so the deprecated
   * `execCommand` path is the fallback rather than the legacy.
   */
  const copy = (value: string) => {
    const nav = win && win.navigator;
    if (nav && nav.clipboard && nav.clipboard.writeText) {
      void nav.clipboard.writeText(value).catch(() => legacyCopy(value));
      return;
    }
    legacyCopy(value);
  };

  const legacyCopy = (value: string) => {
    try {
      const area = doc.createElement("textarea");
      area.value = value;
      area.setAttribute("readonly", "true");
      area.style.position = "fixed";
      area.style.opacity = "0";
      doc.body.appendChild(area);
      area.select();
      doc.execCommand("copy");
      doc.body.removeChild(area);
    } catch {
      // A blocked clipboard is not worth an error message on a wedding page.
      // The number is on screen and can be read; the notice is the only lie.
    }
  };

  button.addEventListener("click", () => {
    const override = (state.__srgGiftCopyValue || "").trim();
    // Whitespace only: a designer formats `1234 5678 90` for reading, and the
    // clipboard should carry the digits. Anything else typed into the number —
    // a dash, a bank prefix — is the designer's decision and is preserved.
    const displayed = ((numberEl && numberEl.textContent) || "").replace(/\s+/g, "");
    const value = override || displayed;
    if (!value) return;

    copy(value);
    flash();
  });
};
