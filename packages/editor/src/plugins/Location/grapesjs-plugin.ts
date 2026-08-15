import type { Plugin } from "grapesjs";
import {
  BLOCK_CATEGORY_SECTIONS,
  lockDefinitions,
  SRG_GROUP_PROP,
} from "../../blocks";

/**
 * *Lokasi Acara* — the venue, with a map and a directions link.
 *
 * ## The gap this closes
 *
 * GrapesJS ships a `map` type and it does render headlessly — its **constructor**
 * (not its view) composes `src` from the `address`/`zoom`/`mapType` model props. But
 * `address` is an ordinary `changeProp` trait, and the bind picker writes exactly two
 * traits: `content` on a text node and `src` on an image. So **a customer could not
 * change their own venue.** They would have to open the editor, which is the opposite
 * of what content fields are for. That is the hole, and it is a product hole rather
 * than a styling one.
 *
 * ## Why the address is a bound text node, not a bound attribute
 *
 * A resolver on a custom attribute does work (see `render/attribute-resolver.test.ts`),
 * but a visible, bound `[data-loc="address"]` text node is better on three counts:
 * the guest has to *read* the address anyway and long-press it to copy; one copy
 * cannot drift from another; and it needs no new bind-picker plumbing, because an
 * ordinary `type: "text"` already gets the bind button for free.
 *
 * Resolution order, and it matters: the visible bound node wins, the designer's
 * `address` trait is the fallback, and nothing means no map and no link. **A map that
 * disagrees with the address printed above it is worse than no map.**
 *
 * ## Why a plain iframe, not `type: "map"`
 *
 * Three reasons, in order of weight:
 *
 * 1. **The privacy default is click-to-load.** `type: "map"` computes `src` in its
 *    constructor, so the Google URL is in the published HTML and the browser fetches
 *    it before any script runs. Opt-in is impossible with it.
 * 2. `getMapUrl` **does not encode the address**, so a venue containing `&` or `#`
 *    corrupts its own query.
 * 3. `parseFromSrc` runs whenever `src` is present and writes `address`/`zoom`/
 *    `mapType` back *from* the URL — so anything that sets `src` silently overwrites
 *    the designer's traits on the next load.
 *
 * ⚠️ Consequently the script writes `src` on the **element only, never the model**. A
 * saved `src` containing `maps.google.com` would make `ComponentMap.isComponent` claim
 * this iframe as a core `map` on the next parse. Same rule, same reason, as the
 * repaired image `updateSrc`.
 *
 * This block supersedes the `srg-map-1` primitive, which dropped a bare `type: "map"`
 * and therefore shipped an always-on third-party request.
 */

const text = (
  tagName: string,
  content: string,
  attributes: Record<string, string>,
  name?: string,
) => ({
  tagName,
  type: "text",
  ...(name ? { name } : {}),
  attributes,
  components: [{ type: "textnode", content }],
});

export const GjsPluginLocationBlock: Plugin = (editor) => {
  editor.Components.addType("srg-comp-location-1", {
    model: {
      defaults: {
        name: "Lokasi",
        [SRG_GROUP_PROP]: true,
        script,
        "script-props": [
          "address",
          "zoom",
          "mapType",
          "mapMode",
          "mapsUrl",
          "previewState",
        ],
        attributes: {
          class: ["srg-location", "w-full", "max-w-sm", "mx-auto", "p-4"],
        },
        // Component definitions, never an HTML string: a string `components` is parsed
        // through DOMParser, which does not exist in Node, so it renders on the canvas
        // and 500s the published page once placed.
        components: lockDefinitions([
          {
            tagName: "div",
            name: "Container",
            attributes: { class: "flex flex-col gap-3" },
            components: [
              text("h3", "Lokasi Acara", { class: "text-lg font-semibold" }),
              text(
                "p",
                "Grand Ballroom, Hotel Mulia",
                { "data-loc": "venue", class: "text-base font-medium" },
                "Venue name",
              ),
              /**
               * The customer-editable address. An ordinary `type: "text"`, so the
               * existing `content` bind button appears on it with no work here, and
               * the script reads it with `textContent` after `renderProjectData` has
               * already resolved the binding.
               */
              text(
                "p",
                "Jl. Asia Afrika No. 8, Jakarta Pusat",
                {
                  "data-loc": "address",
                  class: "text-sm opacity-80 whitespace-pre-line",
                },
                "Address",
              ),
              {
                tagName: "div",
                name: "Map",
                attributes: {
                  "data-loc": "map-frame",
                  class:
                    "relative w-full aspect-video rounded-lg overflow-hidden bg-black/5",
                },
                components: [
                  {
                    /**
                     * A plain `iframe` with **no `src`** and **no `type`**. No `src`
                     * because nothing should reach Google until a guest asks; no
                     * `type` because `map` would defeat that (see the docblock), and
                     * an absent type is legal — it gets GrapesJS's `default`.
                     *
                     * `referrerpolicy="no-referrer"` is authored rather than scripted
                     * so it holds even if the script never runs. It matters because
                     * the page URL *is* a capability when it carries `?to=`, and no
                     * `Referrer-Policy` header is configured anywhere.
                     */
                    tagName: "iframe",
                    name: "Map frame",
                    attributes: {
                      "data-loc": "map",
                      title: "Peta lokasi",
                      loading: "lazy",
                      referrerpolicy: "no-referrer",
                      class: "absolute inset-0 w-full h-full border-0",
                    },
                  },
                  {
                    tagName: "button",
                    type: "text",
                    name: "Show map",
                    attributes: {
                      type: "button",
                      "data-loc": "map-consent",
                      class:
                        "absolute inset-0 flex items-center justify-center text-sm font-medium",
                    },
                    components: [{ type: "textnode", content: "Tampilkan peta" }],
                  },
                ],
              },
              {
                // No `href` in the definition: the script computes it, because there
                // is no `href` binding and the address is only known once the binding
                // has resolved. A seeded `href="#"` would be a dead link with JS off,
                // which is worse than plain text.
                tagName: "a",
                type: "text",
                name: "Directions",
                attributes: {
                  "data-loc": "directions",
                  target: "_blank",
                  rel: "noopener noreferrer",
                  class: "px-3 py-2 rounded-lg border text-sm self-start",
                },
                components: [{ type: "textnode", content: "Petunjuk arah" }],
              },
            ],
          },
        ]),
        traits: [
          "name",
          {
            type: "text",
            name: "address",
            label: "Address (fallback)",
            changeProp: true,
            default: "",
          },
          { type: "number", name: "zoom", label: "Zoom", changeProp: true, default: 16 },
          {
            type: "select",
            name: "mapType",
            label: "Map type",
            changeProp: true,
            default: "q",
            options: [
              { id: "q", name: "Roadmap" },
              { id: "w", name: "Satellite" },
            ],
          },
          {
            /**
             * Click-to-load by default. Nothing reaches Google until a guest taps, so
             * a published invitation makes no third-party request of its own — which
             * is what keeps `/privacy-policy` and `/cookie-policy` true without a
             * consent banner.
             */
            type: "select",
            name: "mapMode",
            label: "Load map",
            changeProp: true,
            default: "onTap",
            options: [
              { id: "onTap", name: "When the guest taps (no request until then)" },
              { id: "always", name: "On page load" },
            ],
          },
          {
            type: "text",
            name: "mapsUrl",
            label: "Google Maps link (optional)",
            changeProp: true,
            default: "",
          },
          {
            // Editor-only. Both options are states a real page reaches; picking one
            // paints it so its elements are visible, selectable and stylable. The
            // branch that reads it returns before any runtime code.
            type: "select",
            name: "previewState",
            label: "Preview state (editor only)",
            changeProp: true,
            default: "placeholder",
            options: [
              { id: "placeholder", name: "Before the map loads" },
              { id: "map", name: "Map loaded" },
            ],
          },
        ],
      },
    },
  });

  editor.BlockManager.add("srg-location-1", {
    category: BLOCK_CATEGORY_SECTIONS,
    activate: true,
    select: true,
    label: "Lokasi",
    media: `<svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 2a7 7 0 0 0-7 7c0 5.25 7 13 7 13s7-7.75 7-13a7 7 0 0 0-7-7Zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5Z"/></svg>`,
    content: { type: "srg-comp-location-1" },
  });
};

const script = function (
  this: HTMLElement,
  props: {
    address?: string;
    zoom?: number;
    mapType?: string;
    mapMode?: string;
    mapsUrl?: string;
    previewState?: string;
  },
) {
  const root = this;
  const doc = root.ownerDocument;

  const part = (name: string) =>
    root.querySelector<HTMLElement>(`[data-loc="${name}"]`);

  const frame = part("map") as HTMLIFrameElement | null;
  const consent = part("map-consent");
  const link = part("directions") as HTMLAnchorElement | null;

  // No `[data-env]` in the document means **the editor canvas** — that attribute is
  // stamped only by `renderPublicProject`. Defaulting the absent case to
  // `"production"` was a real shipped bug on two earlier blocks.
  const wrapper = doc.querySelector("[data-env]");
  const env = wrapper ? wrapper.getAttribute("data-env") || "production" : "editor";

  /**
   * Resolution order, and the order is the point:
   *   1. the visible bound address node — what the guest actually reads;
   *   2. the designer's `address` trait, for a field the customer cleared (an
   *      unresolvable binding renders **empty**, never as a literal path);
   *   3. nothing → no map, no link.
   */
  const address = (function () {
    const shown = ((part("address") && part("address")!.textContent) || "")
      .replace(/\s+/g, " ")
      .trim();
    return shown || (props.address || "").trim();
  })();

  /**
   * Mirrors `mapEmbedUrl` / `directionsUrl` in `plugins/Location/map-urls.ts`, which
   * are the tested originals. A serialized script cannot import, so these are copies.
   *
   * Note the `encodeURIComponent`: core `getMapUrl` omits it, which is one of the
   * reasons this block does not use the `map` type.
   */
  const embedUrl = function () {
    if (!address) return "";
    const zoom = Number(props.zoom) > 0 ? Math.round(Number(props.zoom)) : 16;
    return (
      "https://maps.google.com/maps?q=" +
      encodeURIComponent(address) +
      "&z=" +
      zoom +
      "&t=" +
      (props.mapType === "w" ? "w" : "q") +
      "&output=embed"
    );
  };

  const directionsHref = function () {
    const explicit = (props.mapsUrl || "").trim();
    if (explicit) return explicit;
    if (!address) return "";
    return (
      "https://www.google.com/maps/dir/?api=1&destination=" +
      encodeURIComponent(address)
    );
  };

  /**
   * ⚠️ Element only, never the model. A saved `src` containing `maps.google.com` makes
   * `ComponentMap.isComponent` claim this iframe as a core `map` on the next parse,
   * and `parseFromSrc` then overwrites the designer's traits from the URL.
   */
  const loadMap = () => {
    const src = embedUrl();
    if (!frame || !src) return;
    frame.setAttribute("src", src);
    if (consent) consent.hidden = true;
  };

  // ── Editor: paint one state, deterministically ──────────────────────────────
  // Returns before any runtime wiring, so no trait can change what a guest sees.
  if (env === "editor") {
    const href = directionsHref();
    if (link) {
      if (href) link.setAttribute("href", href);
      link.hidden = false;
    }
    if (props.previewState === "map") loadMap();
    else if (consent) consent.hidden = false;
    return;
  }

  const bound = root as HTMLElement & { __srgLocationBound?: boolean };
  if (bound.__srgLocationBound) return;
  bound.__srgLocationBound = true;

  const href = directionsHref();
  if (link) {
    // A tap-through to a Google search for an empty string is a defect, not a
    // degraded experience.
    if (href) link.setAttribute("href", href);
    else link.hidden = true;
  }

  if (!address) {
    if (consent) consent.hidden = true;
    return;
  }

  if (props.mapMode === "always") loadMap();
  else if (consent) consent.addEventListener("click", loadMap);
};
