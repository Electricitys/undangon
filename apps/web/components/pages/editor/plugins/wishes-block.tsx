import type { Plugin } from "grapesjs";
import type { Plugin as EditorPlugin } from "@repo/editor/types/plugin";
import {
  BLOCK_CATEGORY_SECTIONS,
  lockDefinitions,
  SRG_GROUP_PROP,
} from "@repo/editor/blocks";

const label = (text: string) => ({
  tagName: "span",
  type: "text",
  components: [{ type: "textnode", content: text }],
});

/**
 * *Ucapan & Doa* — the public wishes wall.
 *
 * ## What it is, against the two things it is not
 *
 * - **RSVP** answers "is Budi coming". It is the only block that asks about
 *   attendance — see below.
 * - **Buku tamu** is the register at the door — already built here as QR check-in,
 *   which is why nothing in this file uses that name.
 * - **This** is a message from anyone who opened the link, signed with a name they
 *   typed themselves. Nothing about it is countable and it needs no guest list, so
 *   it is free.
 *
 * ## This block used to ask about attendance too, and that was the bug
 *
 * It carried a *Hadir / Tidak Hadir / Mungkin* selector under the heading
 * "Konfirmasi kehadiran" — **the same words the RSVP block uses for its own
 * heading**. Both blocks on one page asked a guest the same question twice, and the
 * two answers landed in two tables meaning two different things: one a badge on a
 * message, the other a number somebody caters against.
 *
 * The RSVP block now owns the question on both tiers, including for a reader with no
 * `?to=` code — which is what used to make this block the only place a free-plan
 * invitation could ask at all. A code-less answer still lands in `wishes`, as a row
 * with no message, so the boundary that matters is unchanged: nothing an
 * unauthenticated form does can move `guests.rsvp`.
 *
 * `wishes.attendance` is therefore `unknown` on everything written from here now.
 * The badge stays in the template item because rows written before this change carry
 * a real value, and dropping it would silently erase what those people said.
 *
 * ## Why the list is built in the browser
 *
 * GrapesJS data collections exist in the library but are wired up nowhere in this
 * codebase, and both reserved data sources (`content`, `guest`) are single-record
 * by construction — so there is no server-side or canvas-side primitive that
 * renders N of anything. The script therefore **clones a designer-styled template
 * item**. The upshot is that this feature does not wait on the repeater work that
 * still blocks digital-gift and galleries.
 *
 * The template item ships with a real class (`srg-wish-item`) on purpose: GrapesJS
 * styles a component through its classes when it has any, so whatever a designer
 * does to the template lands on `.srg-wish-item` and every clone inherits it.
 * Clones drop their `id` so the rendered DOM stays valid.
 */
export const GjsPluginWishesBlock: Plugin = (editor) => {
  const category = BLOCK_CATEGORY_SECTIONS;

  editor.Components.addType("srg-comp-wishes-1", {
    model: {
      defaults: {
        name: "Ucapan & Doa",
        [SRG_GROUP_PROP]: true,
        script,
        "script-props": ["successMessage", "pageSize", "previewState"],
        attributes: {
          class: ["srg-wishes", "w-full", "max-w-sm", "mx-auto", "p-4"],
        },
        // Component definitions, never an HTML string: GrapesJS parses a string
        // `components` through `DOMParser`, which does not exist in Node, so a
        // string block 500s the published page the moment it is placed.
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
                  {
                    tagName: "h3",
                    type: "text",
                    attributes: { class: "text-lg font-semibold" },
                    components: [{ type: "textnode", content: "Ucapan & Doa" }],
                  },
                  {
                    tagName: "p",
                    type: "text",
                    attributes: { class: "text-sm opacity-70" },
                    components: [
                      {
                        type: "textnode",
                        content: "Kirimkan doa dan ucapan untuk kami",
                      },
                    ],
                  },
                ],
              },
              {
                tagName: "div",
                name: "Form",
                attributes: { "data-wish": "form", class: "flex flex-col gap-3" },
                components: [
                  {
                    tagName: "label",
                    name: "Name",
                    attributes: { class: "flex flex-col gap-1 text-sm" },
                    components: [
                      label("Nama"),
                      {
                        tagName: "input",
                        attributes: {
                          "data-wish": "name",
                          type: "text",
                          maxlength: "60",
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
                      label("Ucapan"),
                      {
                        tagName: "textarea",
                        attributes: {
                          "data-wish": "message",
                          rows: "3",
                          maxlength: "500",
                          class: "px-3 py-2 rounded-lg border",
                        },
                      },
                    ],
                  },
                  // There was a *Hadir / Tidak Hadir / Mungkin* selector here,
                  // under the heading "Konfirmasi kehadiran" — the same words the
                  // RSVP block uses for its own heading. Two blocks on one page
                  // asked a guest the same question twice, and the two answers went
                  // to two tables and meant two different things. Attendance is the
                  // RSVP block's job now, on both tiers; this block is messages.
                  //
                  // `wishes.attendance` still exists and is still rendered as a
                  // badge below, because rows written before this change carry a
                  // real value. New wishes leave it `unknown`.
                  {
                    // The honeypot. Named `website` because that is what a bot
                    // filling every field expects to find; a field called
                    // `honeypot` would simply be skipped. Hidden with inline
                    // styles rather than a class so a designer purging unused CSS
                    // cannot accidentally reveal it.
                    tagName: "input",
                    name: "Do not fill",
                    attributes: {
                      "data-wish": "website",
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
                      "data-wish": "submit",
                      class:
                        "px-3 py-2 rounded-lg text-sm font-semibold bg-black text-white",
                    },
                    components: [{ type: "textnode", content: "Kirim Ucapan" }],
                  },
                ],
              },
              {
                tagName: "p",
                type: "text",
                attributes: { "data-wish": "status", class: "text-sm", hidden: "true" },
              },
              {
                tagName: "p",
                type: "text",
                attributes: {
                  "data-wish": "empty",
                  class: "text-sm opacity-70",
                  hidden: "true",
                },
                components: [
                  {
                    type: "textnode",
                    content: "Belum ada ucapan. Jadilah yang pertama!",
                  },
                ],
              },
              {
                tagName: "div",
                name: "List",
                attributes: { "data-wish": "list", class: "flex flex-col gap-3" },
                components: [
                  {
                    // **The template item.** Styled once by the designer, cloned
                    // per wish by the script. It carries a class so GrapesJS
                    // styles `.srg-wish-item` rather than an id, which is what
                    // makes the clones inherit.
                    tagName: "div",
                    name: "Wish item",
                    attributes: {
                      "data-wish": "item",
                      class: "srg-wish-item flex flex-col gap-1 p-3 rounded-lg border",
                    },
                    components: [
                      {
                        tagName: "div",
                        name: "Item header",
                        attributes: { class: "flex items-center gap-2" },
                        components: [
                          {
                            tagName: "span",
                            type: "text",
                            attributes: {
                              "data-wish-field": "name",
                              class: "text-sm font-medium",
                            },
                            components: [{ type: "textnode", content: "Nama Tamu" }],
                          },
                          {
                            tagName: "span",
                            type: "text",
                            attributes: {
                              "data-wish-field": "badge",
                              class:
                                "text-xs px-2 py-0.5 rounded-full border opacity-80",
                            },
                            components: [{ type: "textnode", content: "Hadir" }],
                          },
                        ],
                      },
                      {
                        tagName: "p",
                        type: "text",
                        attributes: {
                          "data-wish-field": "message",
                          class: "text-sm",
                        },
                        components: [
                          {
                            type: "textnode",
                            content: "Selamat menempuh hidup baru, bahagia selalu!",
                          },
                        ],
                      },
                      {
                        tagName: "span",
                        type: "text",
                        attributes: {
                          "data-wish-field": "time",
                          class: "text-xs opacity-60",
                        },
                        components: [{ type: "textnode", content: "Hari ini" }],
                      },
                    ],
                  },
                ],
              },
              {
                tagName: "button",
                type: "text",
                name: "Show more",
                attributes: {
                  type: "button",
                  "data-wish": "more",
                  class: "px-3 py-2 rounded-lg border text-sm",
                  hidden: "true",
                },
                components: [{ type: "textnode", content: "Lihat ucapan lainnya" }],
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
            default: "Terima kasih atas ucapannya!",
          },
          // `askAttendance` was here. Documents saved while it existed still carry
          // the prop; nothing reads it, and there is no migration for block props.
          {
            type: "number",
            name: "pageSize",
            label: "Wishes per page",
            changeProp: true,
            default: 10,
          },
          {
            // Editor-only. Every option is a state a real visitor can land in;
            // picking one paints it so its elements can be selected and styled.
            // It has no effect in preview or production.
            type: "select",
            name: "previewState",
            label: "Preview state (editor only)",
            changeProp: true,
            default: "list",
            options: [
              { id: "list", name: "Form + wishes" },
              { id: "empty", name: "No wishes yet" },
              { id: "sent", name: "Just sent" },
              { id: "closed", name: "Submissions closed" },
            ],
          },
        ],
      },
    },
  });

  editor.BlockManager.add("srg-wishes-1", {
    category,
    activate: true,
    select: true,
    label: "Ucapan & Doa",
    media: `<svg viewBox="0 0 24 24"><path fill="currentColor" d="M20 2H4a2 2 0 0 0-2 2v18l4-4h14a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2ZM7 9h10v2H7V9Zm0 4h7v2H7v-2Z"/></svg>`,
    content: { type: "srg-comp-wishes-1" },
  });
};

/**
 * Wishes block as an Undangon {@link EditorPlugin}. All three surfaces, so the
 * block appears in the panel *and* its script wires up in the headless render.
 */
export const PluginWishesBlock: EditorPlugin = {
  name: "wishes-block",
  label: "Wishes Block",
  plugin: GjsPluginWishesBlock,
  environments: ["editor", "preview", "production"],
};

const script = function (
  this: HTMLElement,
  props: {
    successMessage?: string;
    pageSize?: number;
    previewState?: string;
  },
) {
  const root = this;
  const doc = root.ownerDocument;
  const win = doc.defaultView;

  const part = (name: string) =>
    root.querySelector<HTMLElement>(`[data-wish="${name}"]`);

  const form = part("form");
  const nameInput = part("name") as HTMLInputElement | null;
  const messageInput = part("message") as HTMLTextAreaElement | null;
  const honeypot = part("website") as HTMLInputElement | null;
  const submit = part("submit") as HTMLButtonElement | null;
  const status = part("status");
  const empty = part("empty");
  const list = part("list");
  const more = part("more") as HTMLButtonElement | null;
  const template = part("item");

  /**
   * Attendance labels for the badge on a wish.
   *
   * Kept even though this block no longer *asks* — wishes written while it did carry
   * a real value, and dropping the badge would silently erase what those people
   * said. New wishes are `unknown`, which maps to no badge at all.
   */
  const BADGES: Record<string, string> = {
    attending: "Hadir",
    not_attending: "Tidak Hadir",
    maybe: "Mungkin",
    unknown: "",
  };

  const wrapper = doc.querySelector("[data-env]");
  // Absent `[data-env]` means the editor canvas — the attribute is stamped only
  // by `renderPublicProject`. Defaulting it to "production" was a real shipped
  // bug on the other two blocks: the canvas took a rendered page's branch and
  // half the markup stayed hidden and unstylable.
  const env = wrapper ? wrapper.getAttribute("data-env") || "production" : "editor";
  const guestCode = wrapper ? wrapper.getAttribute("data-guest-code") || "" : "";

  const say = (text: string) => {
    if (!status) return;
    status.textContent = text;
    status.hidden = !text;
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

  /** Fills one item node from a wish, leaving every style the designer set. */
  const fill = (node: HTMLElement, wish: Record<string, unknown>) => {
    const set = (field: string, text: string) => {
      const el = node.querySelector<HTMLElement>(`[data-wish-field="${field}"]`);
      if (!el) return;
      // `textContent`, never `innerHTML`: this is a string a stranger typed into
      // a public form, and it is rendered on somebody's wedding page.
      el.textContent = text;
      if (field === "badge") el.hidden = !text;
    };

    set("name", String(wish.name ?? ""));
    set("message", String(wish.message ?? ""));
    set("badge", BADGES[String(wish.attendance ?? "unknown")] ?? "");

    const at = wish.createdAt ? new Date(String(wish.createdAt)) : null;
    set(
      "time",
      at && !Number.isNaN(at.getTime())
        ? at.toLocaleDateString(undefined, {
            day: "numeric",
            month: "short",
            year: "numeric",
          })
        : "",
    );

    node.setAttribute("data-verified", wish.verified ? "true" : "false");
  };

  const cloneItem = (wish: Record<string, unknown>): HTMLElement | null => {
    if (!template) return null;
    const node = template.cloneNode(true) as HTMLElement;
    // Duplicated ids are invalid HTML; the class is what carries the styling.
    node.removeAttribute("id");
    node.removeAttribute("data-wish");
    node.setAttribute("data-wish-clone", "true");
    node.hidden = false;
    fill(node, wish);
    return node;
  };

  const clearClones = () => {
    root
      .querySelectorAll('[data-wish-clone="true"]')
      .forEach((node) => node.remove());
  };

  // ── Editor: paint one state, deterministically and offline ────────────────
  if (env === "editor") {
    const state = props.previewState || "list";

    if (honeypot) honeypot.hidden = false; // still off-screen; just not removed

    clearClones();

    if (state === "closed") {
      if (form) form.hidden = true;
      if (empty) empty.hidden = true;
      if (template) template.hidden = false;
      if (more) more.hidden = true;
      say("Ucapan sudah ditutup untuk undangan ini.");
      return;
    }

    if (form) form.hidden = false;
    say(state === "sent" ? props.successMessage || "Terima kasih atas ucapannya!" : "");

    if (state === "empty") {
      if (empty) empty.hidden = false;
      // The template stays visible even with nothing to show — it is the thing
      // being styled, and hiding it would make this state unstylable.
      if (template) template.hidden = false;
      if (more) more.hidden = true;
      return;
    }

    if (empty) empty.hidden = true;
    if (template) template.hidden = false;
    if (more) more.hidden = false;

    // Two extra samples beside the template, so a designer can see the spacing
    // between items rather than guessing at it from one.
    [
      {
        name: "Rina & Doni",
        message: "Selamat ya! Semoga sakinah, mawaddah, warahmah.",
        attendance: "attending",
        verified: true,
        createdAt: new Date().toISOString(),
      },
      {
        name: "Keluarga Hasan",
        message: "Maaf belum bisa hadir, doa terbaik dari kami.",
        attendance: "not_attending",
        verified: false,
        createdAt: new Date().toISOString(),
      },
    ].forEach((wish) => {
      const node = cloneItem(wish);
      if (node && list) list.appendChild(node);
    });

    return;
  }

  // Guard against the script running twice — GrapesJS re-runs it on re-render,
  // and a second binding would double-post.
  const bound = root as HTMLElement & { __srgWishesBound?: boolean };
  if (bound.__srgWishesBound) return;
  bound.__srgWishesBound = true;

  // The template is the prototype, not a wish. Hide it before anything renders.
  if (template) template.hidden = true;
  if (more) more.hidden = true;
  if (empty) empty.hidden = true;

  const slug = slugFromPath();
  const pageSize = Math.min(30, Math.max(1, Number(props.pageSize) || 10));

  let page = 0;
  let closed = false;

  const loadPage = async (next: number) => {
    if (!slug) return;
    try {
      const res = await fetch(
        `/api/invitations/public/${encodeURIComponent(slug)}/wishes?page=${next}&limit=${pageSize}`,
      );
      if (!res.ok) return;

      const body = await res.json();
      closed = Boolean(body.closed);
      if (closed && form) {
        form.hidden = true;
        say("Ucapan sudah ditutup untuk undangan ini.");
      }

      (body.docs as Record<string, unknown>[]).forEach((wish) => {
        const node = cloneItem(wish);
        if (node && list) list.appendChild(node);
      });

      page = body.page;
      if (more) more.hidden = !body.hasNextPage;
      if (empty) empty.hidden = body.totalDocs !== 0;
    } catch {
      // A wall that fails to load costs the wishes, not the invitation. The
      // form stays usable.
    }
  };

  more?.addEventListener("click", () => void loadPage(page + 1));

  submit?.addEventListener("click", async () => {
    const name = nameInput?.value.trim() ?? "";
    const message = messageInput?.value.trim() ?? "";

    if (!name || !message) {
      say("Isi nama dan ucapan terlebih dahulu.");
      return;
    }

    // Preview renders real published pages, and a designer proofreading must not
    // post to a real wall. Same `data-env` guard the other two blocks use.
    if (env === "preview") {
      say("Pratinjau: ucapan tidak dikirim.");
      return;
    }

    submit.disabled = true;
    say("Mengirim…");

    try {
      const res = await fetch(
        `/api/invitations/public/${encodeURIComponent(slug)}/wishes`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name,
            message,
            // No `attendance`: the server defaults it to `unknown`. This block
            // stopped asking — the RSVP block owns that question on both tiers.
            // Attribution when the reader came from their own link. The server
            // ignores a code that is not this invitation's.
            to: guestCode || undefined,
            website: honeypot?.value || undefined,
          }),
        },
      );

      if (!res.ok) {
        const body = await res.json().catch(() => null);
        say(
          res.status === 429
            ? "Terlalu banyak percobaan. Coba lagi sebentar lagi."
            : body?.errors?.[0]?.message || "Gagal mengirim. Coba lagi.",
        );
        return;
      }

      const body = await res.json();
      say(
        body.pending
          ? "Ucapan Anda terkirim dan sedang ditinjau."
          : props.successMessage || "Terima kasih atas ucapannya!",
      );

      if (messageInput) messageInput.value = "";

      // Show it immediately rather than making them refresh — except when it is
      // held for review, where claiming it is on the wall would be a lie they
      // could check.
      if (body.wish && list && !body.duplicate) {
        const node = cloneItem(body.wish);
        if (node) list.insertBefore(node, list.firstChild);
        if (empty) empty.hidden = true;
      }
    } catch {
      say("Gagal mengirim. Periksa koneksi Anda dan coba lagi.");
    } finally {
      submit.disabled = false;
    }
  });

  void loadPage(1);
};
