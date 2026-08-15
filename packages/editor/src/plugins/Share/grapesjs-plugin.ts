import type { Plugin } from "grapesjs";
import {
  BLOCK_CATEGORY_SECTIONS,
  lockDefinitions,
  SRG_GROUP_PROP,
} from "../../blocks";

/**
 * *Bagikan Undangan* — copy the link, or hand it to WhatsApp.
 *
 * ## What this block is for
 *
 * Sharing is the loop the free tier is built on: a free invitation has no guest list,
 * so the only way it reaches anybody is a reader passing it on. That is also the
 * argument the wishes wall was justified by. A block that makes passing it on one tap
 * is the other half of it.
 *
 * ## The one decision that matters: the shared URL has `?to=` stripped
 *
 * A guest's code is a capability — whoever holds it can read that guest's name and
 * reply on their behalf. Forwarding `location.href` from a personalised page would
 * hand it to a whole group chat. So the URL is **rebuilt** from origin plus slug, never
 * filtered, so every parameter and the fragment are gone by construction. See
 * `canonical-url.ts` for the full argument; this file's script carries an inlined copy
 * because a serialized script cannot import.
 *
 * ## Why the clipboard code is duplicated rather than shared
 *
 * The gift block's `accountScript` already has a working clipboard-with-fallback, and
 * this is a copy of its *shape*, not an import. A component `script` is serialized
 * through `Function.prototype.toString()` and evaluated in the page with **no module
 * scope**: an imported helper compiles, type-checks, lints, renders — and then throws
 * `is not defined` at click time on the published page, where no smoke test and no
 * 200-check will ever see it. Do not "de-duplicate" these later. There is a test that
 * asserts this script carries its own fallback.
 *
 * ## Preview is allowed, deliberately
 *
 * The wishes and RSVP blocks refuse to act in `preview` because they **write**.
 * Sharing writes nothing, and a host proofreading wants to check that the link is the
 * one that will exist. Do not add a preview guard here.
 */

const text = (
  tagName: string,
  content: string,
  extra: Record<string, unknown> = {},
) => ({
  tagName,
  type: "text",
  components: [{ type: "textnode", content }],
  ...extra,
});

export const GjsPluginShareBlock: Plugin = (editor) => {
  editor.Components.addType("srg-comp-share-1", {
    model: {
      defaults: {
        name: "Bagikan",
        [SRG_GROUP_PROP]: true,
        script,
        "script-props": ["shareText", "showNative", "previewState"],
        attributes: {
          class: ["srg-share", "w-full", "max-w-sm", "mx-auto", "p-4"],
        },
        // Component definitions, never an HTML string: GrapesJS parses a string
        // `components` through DOMParser, which does not exist in Node, so a string
        // block renders on the canvas and 500s the published page once placed.
        components: lockDefinitions([
          {
            tagName: "div",
            name: "Container",
            attributes: { class: "flex flex-col gap-3" },
            components: [
              text("h3", "Bagikan Undangan", {
                attributes: { class: "text-lg font-semibold" },
              }),
              text("p", "Bantu kami mengabarkan hari bahagia ini", {
                attributes: { class: "text-sm opacity-70" },
              }),
              {
                /**
                 * The link, shown as text so a guest can read and long-press it —
                 * and so the block is not a pair of buttons whose destination is a
                 * mystery. Filled by the script; seeded with a plausible value so
                 * the row is never an unstylable empty line on the canvas.
                 */
                tagName: "div",
                name: "Link",
                attributes: {
                  "data-share": "url",
                  class:
                    "px-3 py-2 rounded-lg border text-xs break-all opacity-80",
                },
                components: [
                  { type: "textnode", content: "https://undangon.com/i/contoh" },
                ],
              },
              {
                tagName: "div",
                name: "Actions",
                attributes: { class: "flex flex-wrap gap-2" },
                components: [
                  {
                    tagName: "button",
                    type: "text",
                    name: "Copy",
                    attributes: {
                      type: "button",
                      "data-share": "copy",
                      class:
                        "flex-1 px-3 py-2 rounded-lg border text-sm font-medium",
                    },
                    components: [{ type: "textnode", content: "Salin Tautan" }],
                  },
                  {
                    // No `href` in the definition: the script computes it, because
                    // there is no `href` binding and the URL is only knowable at
                    // runtime. A seeded `href="#"` would be a dead link with JS off,
                    // which is worse than plain text.
                    tagName: "a",
                    type: "text",
                    name: "WhatsApp",
                    attributes: {
                      "data-share": "whatsapp",
                      target: "_blank",
                      rel: "noopener noreferrer",
                      class:
                        "flex-1 px-3 py-2 rounded-lg text-sm font-semibold text-center bg-black text-white",
                    },
                    components: [{ type: "textnode", content: "WhatsApp" }],
                  },
                  {
                    // Hidden until feature-detected: `navigator.share` exists on
                    // mobile and on almost no desktop, and a button that does nothing
                    // is worse than one that is absent.
                    tagName: "button",
                    type: "text",
                    name: "Share sheet",
                    attributes: {
                      type: "button",
                      "data-share": "native",
                      hidden: "true",
                      class:
                        "flex-1 px-3 py-2 rounded-lg border text-sm font-medium",
                    },
                    components: [{ type: "textnode", content: "Bagikan…" }],
                  },
                ],
              },
              {
                tagName: "p",
                type: "text",
                name: "Copied notice",
                attributes: {
                  "data-share": "copied",
                  class: "text-sm opacity-70",
                  hidden: "true",
                },
                components: [{ type: "textnode", content: "Tautan disalin" }],
              },
              {
                /**
                 * An optional override for the message text, so the **couple** can own
                 * the wording through a content field rather than the designer owning
                 * it through a trait. An ordinary `type: "text"`, so the existing bind
                 * button appears on it with no new plumbing; hidden with inline styles
                 * rather than a class, so purging unused CSS cannot reveal it.
                 *
                 * The script prefers it when non-empty and falls back to the trait.
                 */
                tagName: "div",
                type: "text",
                name: "Message (optional binding)",
                attributes: {
                  "data-share": "message",
                  "aria-hidden": "true",
                  style:
                    "position:absolute;left:-9999px;width:1px;height:1px;opacity:0;",
                },
              },
            ],
          },
        ]),
        traits: [
          "name",
          {
            type: "text",
            name: "shareText",
            label: "Share message",
            changeProp: true,
            default: "Kami mengundang Anda ke hari bahagia kami 💐",
          },
          {
            type: "checkbox",
            name: "showNative",
            label: "Offer the device share sheet",
            changeProp: true,
            default: true,
          },
          {
            // Editor-only. Every option is a state a real reader lands in; picking one
            // paints it so its elements are visible, selectable and stylable. It has
            // no effect in preview or production — the branch that reads it returns
            // before any runtime code.
            type: "select",
            name: "previewState",
            label: "Preview state (editor only)",
            changeProp: true,
            default: "idle",
            options: [
              { id: "idle", name: "Idle" },
              { id: "copied", name: "Just copied" },
              { id: "native", name: "Device share sheet available" },
            ],
          },
        ],
      },
    },
  });

  editor.BlockManager.add("srg-share-1", {
    category: BLOCK_CATEGORY_SECTIONS,
    activate: true,
    select: true,
    label: "Bagikan",
    media: `<svg viewBox="0 0 24 24"><path fill="currentColor" d="M18 16.08c-.76 0-1.44.3-1.96.77L8.91 12.7c.05-.23.09-.46.09-.7s-.04-.47-.09-.7l7.05-4.11c.54.5 1.25.81 2.04.81a3 3 0 1 0-3-3c0 .24.04.47.09.7L8.04 9.81A2.99 2.99 0 0 0 3 12a3 3 0 0 0 5.04 2.19l7.12 4.16c-.05.21-.08.43-.08.65a2.92 2.92 0 1 0 2.92-2.92Z"/></svg>`,
    content: { type: "srg-comp-share-1" },
  });
};

const script = function (
  this: HTMLElement,
  props: {
    shareText?: string;
    showNative?: boolean;
    previewState?: string;
  },
) {
  const root = this;
  const doc = root.ownerDocument;
  const win = doc.defaultView;

  const part = (name: string) =>
    root.querySelector<HTMLElement>(`[data-share="${name}"]`);

  const urlEl = part("url");
  const copyBtn = part("copy");
  const waLink = part("whatsapp") as HTMLAnchorElement | null;
  const nativeBtn = part("native");
  const notice = part("copied");

  /**
   * No `[data-env]` in the document means **the editor canvas** — that attribute is
   * stamped only by `renderPublicProject`. Defaulting the absent case to
   * `"production"` was a real shipped bug on two earlier blocks.
   */
  const wrapper = doc.querySelector("[data-env]");
  const env = wrapper ? wrapper.getAttribute("data-env") || "production" : "editor";

  /**
   * The message: a bound override wins over the designer's trait, so the couple can
   * own the wording from their content form.
   */
  const message = (function () {
    const bound = part("message");
    const custom = ((bound && bound.textContent) || "").trim();
    return custom || (props.shareText || "").trim();
  })();

  /**
   * Mirrors `canonicalInvitationUrl` in `plugins/Share/canonical-url.ts`, which is the
   * tested original. A serialized script cannot import, so this is a copy.
   *
   * **The `?to=` code is a capability**: whoever holds a guest's link can read that
   * guest's name and reply on their behalf. Rebuilding from origin + slug drops every
   * parameter and the fragment by construction, rather than by a filter that has to
   * keep pace with a list of names. It also yields the real public URL when a host is
   * proofreading at `/i/<slug>/preview`.
   */
  const canonicalUrl = function () {
    const loc = win && win.location;
    if (!loc || !loc.origin) return "";
    const parts = loc.pathname.split("/").filter(Boolean);
    // By segment, NOT the last one — `/i/<slug>/preview` would give "preview".
    const marker = parts.indexOf("i");
    const slug = marker >= 0 ? parts[marker + 1] : parts[parts.length - 1];
    if (!slug) return "";
    return loc.origin + "/i/" + slug;
  };

  const setNotice = (on: boolean) => {
    if (notice) notice.hidden = !on;
  };

  // ── Editor: paint one state, deterministically and offline ──────────────────
  //
  // Returns before every line of runtime code, so no trait can change what a real
  // reader sees, and nothing here needs a live URL to be stylable.
  if (env === "editor") {
    const state = props.previewState || "idle";
    if (urlEl) urlEl.textContent = "https://undangon.com/i/contoh-undangan";
    if (waLink) waLink.removeAttribute("href");
    if (nativeBtn) nativeBtn.hidden = state !== "native";
    setNotice(state === "copied");
    return;
  }

  const url = canonicalUrl();

  // Nothing to share. Not an error — it is what a block dropped somewhere other than
  // an invitation page looks like — so the block goes quiet rather than offering
  // buttons that would copy an empty string.
  if (!url) {
    if (copyBtn) copyBtn.hidden = true;
    if (waLink) waLink.hidden = true;
    if (nativeBtn) nativeBtn.hidden = true;
    return;
  }

  if (urlEl) urlEl.textContent = url;

  // `wa.me` with no number opens the contact picker on mobile and web.whatsapp.com on
  // desktop, which is what "share with somebody" should do.
  if (waLink) {
    waLink.setAttribute(
      "href",
      "https://wa.me/?text=" + encodeURIComponent(message + "\n" + url),
    );
  }

  // Guard against the script running twice on the same element — GrapesJS re-runs it
  // on every re-render, and a second binding would stack the timeouts and double-fire
  // the copy.
  const bound = root as HTMLElement & { __srgShareBound?: boolean };
  if (bound.__srgShareBound) return;
  bound.__srgShareBound = true;

  let timer = 0;

  const flash = () => {
    setNotice(true);
    if (!win) return;
    if (timer) win.clearTimeout(timer);
    timer = win.setTimeout(() => setNotice(false), 2000);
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
      flash();
    } catch (err) {
      // A blocked clipboard is not worth an error message on a wedding page. The
      // link is on screen as text, so there is still a way through.
    }
  };

  /**
   * `navigator.clipboard` is unavailable outside a secure context and can be refused
   * inside the editor's `about:blank` iframe, so `execCommand` is the fallback rather
   * than the legacy.
   */
  const copy = (value: string) => {
    const nav = win && win.navigator;
    if (nav && nav.clipboard && nav.clipboard.writeText) {
      void nav.clipboard
        .writeText(value)
        .then(flash)
        .catch(() => legacyCopy(value));
      return;
    }
    legacyCopy(value);
  };

  copyBtn?.addEventListener("click", () => copy(url));

  const nav = win && win.navigator;
  if (nativeBtn && nav && nav.share && props.showNative !== false) {
    nativeBtn.hidden = false;
    nativeBtn.addEventListener("click", () => {
      // A dismissed share sheet rejects with AbortError. That is a user changing
      // their mind, not a failure, so it is swallowed like any other.
      void nav.share({ title: doc.title, text: message, url }).catch(() => {});
    });
  }
};
