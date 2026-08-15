import type { Plugin } from "grapesjs";
import { BLOCK_CATEGORY_SECTIONS } from "../../blocks";
import { gallerySection } from "./definitions";

/**
 * *Galeri* — a photo grid with a lightbox.
 *
 * Two things markup cannot do, which is why this is a block: a lightbox needs a
 * `script`, and a customer-owned set of photos needs a repeater. See `definitions.ts` for
 * why the two halves are composed rather than forked into two component types.
 *
 * ## The script never touches an id, and that is load-bearing
 *
 * Photos are enumerated **live, by attribute, at interaction time**. Three reasons, each
 * sufficient on its own:
 *
 * - `data-collection` rows are clones of one template and **share their `attributes`
 *   object**, so `data-gallery="item"` is on every row for free while their `id` is
 *   shared until `withUniqueIds` splits it — in the rendered *string*, after the script
 *   text is already frozen. `withUniqueIds` deliberately skips `<script>` bodies, so an
 *   id literal in here would address row 1 forever, silently.
 * - `rebuildChildrenFromCollection` re-materialises rows on every data change, so the row
 *   count moves under the script while the re-entrancy guard prevents a rebind.
 * - Static cards are draggable and removable by design, so their count moves too.
 */
export const GjsPluginGalleryBlock: Plugin = (editor) => {
  editor.Components.addType("srg-comp-gallery-1", {
    model: {
      defaults: {
        ...gallerySection(),
        // `as never` only at this boundary: `blocks/types`' `ComponentDefinition` is
        // deliberately loose (`components?: … | unknown`) so it can describe any saved
        // tree, and GrapesJS's own `defaults` type is narrower. Same cast, same reason,
        // as `content: repeatCollectionDefinition(field) as never`.
        components: gallerySection().components as never,
        script,
        "script-props": ["lightbox", "previewState"],
        traits: [
          "name",
          {
            type: "checkbox",
            name: "lightbox",
            label: "Open photos in a lightbox",
            changeProp: true,
            default: true,
          },
          {
            // Editor-only. A `fixed inset-0` overlay is unstylable unless a designer can
            // hold it open — the cover block's problem, and its docblock records that its
            // equivalent trait silently never worked because `env` defaulted wrong.
            type: "select",
            name: "previewState",
            label: "Preview state (editor only)",
            changeProp: true,
            default: "grid",
            options: [
              { id: "grid", name: "Grid" },
              { id: "lightbox", name: "Lightbox open" },
            ],
          },
        ],
      },
    },
  });

  editor.BlockManager.add("srg-gallery-1", {
    category: BLOCK_CATEGORY_SECTIONS,
    activate: true,
    select: true,
    label: "Galeri",
    media: `<svg viewBox="0 0 24 24"><path fill="currentColor" d="M21 3H3a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h18a1 1 0 0 0 1-1V4a1 1 0 0 0-1-1Zm-1 16H4V5h16v14ZM6 17l3.5-4.5L12 15l3-3.5L18 17H6Z"/></svg>`,
    content: { type: "srg-comp-gallery-1" },
  });
};

const script = function (
  this: HTMLElement,
  props: { lightbox?: boolean; previewState?: string },
) {
  const root = this;
  const doc = root.ownerDocument;

  const part = (name: string) =>
    root.querySelector<HTMLElement>(`[data-gallery="${name}"]`);

  const overlay = part("lightbox");
  const stage = part("stage") as HTMLImageElement | null;
  const caption = part("lightbox-caption");
  const counter = part("counter");

  /**
   * Live, by attribute, at call time — never cached and never by id. See the docblock:
   * repeat rows share one `attributes` object, and `withUniqueIds` rewrites ids after
   * this text is frozen.
   */
  const allItems = () =>
    Array.prototype.slice.call(
      root.querySelectorAll('[data-gallery="item"]'),
    ) as HTMLElement[];

  /**
   * Whether a card has a real photo behind it.
   *
   * The test is **not** emptiness: GrapesJS exports its own placeholder for an `image`
   * with no source — an inline `data:image/svg+xml` of a grey mountain — so the attribute
   * is never blank. A chosen photo is always a URL from the asset library or a bound
   * content field, so a `data:` source means nobody picked one. Same detection, same
   * reason, as the gift block's QRIS check.
   */
  const chosen = (item: HTMLElement) => {
    const img = item.querySelector("img");
    const src = (img && img.getAttribute("src")) || "";
    return Boolean(src) && src.slice(0, 5) !== "data:";
  };

  /** The photos a guest can actually see, which is what the lightbox counts. */
  const items = () => allItems().filter(chosen);

  const setOpen = (open: boolean) => {
    if (overlay) overlay.setAttribute("data-open", open ? "true" : "false");
  };

  const isOpen = () => overlay?.getAttribute("data-open") === "true";

  /** Parked on the element, not closed over — a later script run never rebinds. */
  const index = () => Number(overlay?.getAttribute("data-index") || 0);

  /** Paints one photo onto the stage. Shared by the editor branch and the runtime one. */
  const showItem = (item: HTMLElement, at: number, total: number) => {
    if (!overlay) return;
    const img = item.querySelector("img");

    if (stage) {
      // The row's own resolved URL: in production `getAttrToHTML` lets the `src` prop
      // win, and on the canvas the repaired `updateSrc` writes each row's element.
      stage.setAttribute("src", (img && img.getAttribute("src")) || "");
      stage.setAttribute("alt", (img && img.getAttribute("alt")) || "");
    }

    const own = item.querySelector('[data-gallery="caption"]');
    if (caption) {
      // textContent, never innerHTML: a caption is a string somebody typed into a form
      // and it is rendered on a public page.
      caption.textContent = (own && own.textContent) || "";
      caption.hidden = !caption.textContent;
    }

    if (counter) counter.textContent = at + 1 + " / " + total;
    overlay.setAttribute("data-index", String(at));
  };

  const show = (wanted: number) => {
    const list = items();
    if (!list.length) return;
    // Wraps both ways, so the arrows never dead-end.
    const at = ((wanted % list.length) + list.length) % list.length;
    showItem(list[at]!, at, list.length);
  };

  // No `[data-env]` in the document means **the editor canvas** — that attribute is
  // stamped only by `renderPublicProject`. Defaulting the absent case to `"production"`
  // was a real shipped bug on two earlier blocks.
  const wrapper = doc.querySelector("[data-env]");
  const env = wrapper ? wrapper.getAttribute("data-env") || "production" : "editor";

  // ── Editor: paint one state, then return before any wiring ──────────────────
  //
  // Cards are **never** hidden here, even with no photo picked: an unchosen card is the
  // normal state right up until the designer picks one, and hiding it would make the
  // thing they are trying to style disappear. Same reasoning as the gift block's QRIS.
  if (env === "editor") {
    if (props.previewState === "lightbox") {
      // Seeded from the first item — and from `allItems`, because on the canvas the
      // placeholder cards are the only ones there. An empty black rectangle is not
      // stylable content.
      const first = allItems()[0];
      if (first) showItem(first, 0, allItems().length);
      setOpen(true);
    } else {
      setOpen(false);
    }
    return;
  }

  /**
   * A published gallery hides the cards nobody chose a photo for.
   *
   * Four grey placeholder mountains on somebody's wedding page is a visible defect, and
   * a customer who filled in three of four photo fields should get three photos rather
   * than three photos and a hole. `env`-gated, because on the canvas the placeholder is
   * the design.
   */
  allItems().forEach((item) => {
    if (!chosen(item)) item.hidden = true;
  });

  // GrapesJS re-runs the script on every re-render; a second binding would double-advance
  // the lightbox and stack the keydown handlers.
  const bound = root as HTMLElement & { __srgGalleryBound?: boolean };
  if (bound.__srgGalleryBound) return;
  bound.__srgGalleryBound = true;

  setOpen(false);

  // Grid only. Nothing to bind, and the cards should not look clickable.
  if (props.lightbox === false) {
    items().forEach((item) => item.classList.remove("cursor-zoom-in"));
    return;
  }

  /** Where focus came from, so it can go back. */
  let opener: HTMLElement | null = null;

  const open = (at: number, from: HTMLElement) => {
    opener = from;
    show(at);
    setOpen(true);
    (part("close") as HTMLButtonElement | null)?.focus();
  };

  const close = () => {
    setOpen(false);
    opener?.focus();
    opener = null;
  };

  /**
   * One delegated listener on the section rather than one per card, so rows added,
   * removed or rebuilt later work with no rebinding — which matters because the
   * re-entrancy guard means there is no second chance to bind.
   */
  root.addEventListener("click", (event) => {
    const target = event.target as HTMLElement | null;
    if (!target) return;

    if (target.closest('[data-gallery="close"]')) {
      close();
      return;
    }
    if (target.closest('[data-gallery="prev"]')) {
      show(index() - 1);
      return;
    }
    if (target.closest('[data-gallery="next"]')) {
      show(index() + 1);
      return;
    }
    // The backdrop is the overlay itself, so only a direct hit closes — a click on the
    // photo or the controls must not.
    if (overlay && target === overlay) {
      close();
      return;
    }

    const item = target.closest('[data-gallery="item"]') as HTMLElement | null;
    if (item && !overlay?.contains(item)) {
      event.preventDefault();
      open(items().indexOf(item), item);
    }
  });

  /**
   * Opening by keyboard. Scoped to the section, because a card is only activatable while
   * the lightbox is closed — once it is open the document-level handler below owns the
   * keyboard.
   */
  root.addEventListener("keydown", (event) => {
    if (isOpen()) return;
    if (event.key !== "Enter" && event.key !== " ") return;

    const target = event.target as HTMLElement | null;
    const item = target?.closest('[data-gallery="item"]') as HTMLElement | null;
    if (!item || overlay?.contains(item)) return;

    // Space scrolls the page by default, which would leave the guest looking at a
    // lightbox over a different part of the invitation.
    event.preventDefault();
    open(items().indexOf(item), item);
  });

  doc.addEventListener("keydown", (event) => {
    if (!isOpen()) return;
    if (event.key === "Escape") close();
    else if (event.key === "ArrowLeft") show(index() - 1);
    else if (event.key === "ArrowRight") show(index() + 1);
  });
};
