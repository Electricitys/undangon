import { StyleManagerConfig } from "grapesjs";

/**
 * ## Keywords are a product decision here, not GrapesJS' default
 *
 * `PropertyNumber.parseValue` keeps a non-numeric value **only** if it appears in
 * that property's `fixedValues`; anything else it coerces to `''`, and `''`
 * deletes the declaration. So a keyword this list omits is not "unsupported" —
 * typing it silently throws the value away.
 *
 * GrapesJS' defaults are thin: `['initial','inherit','auto']` for lengths, twelve
 * font keywords for `font-size`, and **`unset`/`revert` nowhere at all** even
 * though they are legal on every property in CSS. Widening them is the supported
 * fix — `Sector` merges an object carrying `extend` *over* the built-in
 * definition — and it is what lets the value field be honest free text. See
 * [ADR 0031].
 *
 * Anything still outside these lists (`calc()`, `var()`, an unknown unit) takes
 * the field's raw path instead, which writes the declaration directly.
 */

/** Legal on every property, and absent from every GrapesJS default. */
const CSS_WIDE = ["initial", "inherit", "unset", "revert"];

/** Offsets: `auto` is the CSS default for all four. */
const OFFSET_KEYWORDS = ["auto", ...CSS_WIDE];

/** Box sizes also take the intrinsic-sizing keywords. */
const SIZE_KEYWORDS = [
  "auto",
  "fit-content",
  "min-content",
  "max-content",
  ...CSS_WIDE,
];

export const DEFAULT_UNDANGON_STYLE_MANAGER_CONFIG = {
  sectors: [
    {
      name: "General",
      open: false,
      properties: [
        "display",
        "float",
        "position",
        { extend: "top", fixedValues: OFFSET_KEYWORDS },
        { extend: "right", fixedValues: OFFSET_KEYWORDS },
        { extend: "left", fixedValues: OFFSET_KEYWORDS },
        { extend: "bottom", fixedValues: OFFSET_KEYWORDS },
        // Free positioning immediately creates stacking questions, and until
        // designer mode there was no control for them at all. Keep new values
        // below `OVERLAY_Z.lightbox` (40) — `overlay/layers.ts` owns the 40/50/60
        // band for the lightbox, the cover and the splash, and an element that
        // outranks them covers the thing that is meant to be covering the page.
        {
          /**
           * Neither `z-index` nor `rotate` exists in GrapesJS' `PropertyFactory`,
           * so a bare string leaves them `type: ''` — a plain box with no step, no
           * units and no keywords. Declaring them properly is what puts them on
           * the same scrubbable control as everything else, and they are exactly
           * the two a designer reaches for after free positioning.
           */
          property: "z-index",
          type: "number",
          // Unitless on purpose: `z-index: 3px` is not a thing.
          units: [],
          default: "auto",
          fixedValues: ["auto", ...CSS_WIDE],
        },
        /**
         * Written by the rotate grip (ADR 0029), and here so it can be read,
         * typed and cleared by hand — a handle that writes a property no panel
         * shows is a trap, and this is one most designers have never met.
         *
         * The **independent** `rotate` property, deliberately not
         * `transform: rotate()`. Every animation preset's keyframes end at
         * `transform: none` with `animation-fill-mode: both`, so a rotation stored
         * in `transform` is wiped forever the moment any entrance finishes — and
         * `transform` is already the field below in Extra. CSS applies `rotate`
         * before `transform`, so the two compose instead of fighting.
         *
         * It renders as a plain **text** input, not a slider: GrapesJS'
         * `PropertyFactory` has no definition for `rotate`, so `build` falls back to
         * `{ property: prop }` and the React dispatcher's `default` branch takes it.
         * Typing `15deg` and clearing both work, which is all this needs to be —
         * a typed control would mean teaching the factory a property the library
         * does not know.
         */
        {
          property: "rotate",
          type: "number",
          units: ["deg", "turn", "rad", "grad"],
          default: "0deg",
          fixedValues: ["none", ...CSS_WIDE],
        },
      ],
    },
    {
      name: "Flex",
      open: false,
      properties: [
        "flex-direction",
        "flex-wrap",
        "justify-content",
        "align-items",
        "align-content",
        "order",
        "flex-basis",
        "flex-grow",
        "flex-shrink",
        "align-self",
      ],
    },
    {
      name: "Dimension",
      open: false,
      properties: [
        { extend: "width", fixedValues: SIZE_KEYWORDS },
        { extend: "height", fixedValues: SIZE_KEYWORDS },
        { extend: "max-width", fixedValues: SIZE_KEYWORDS },
        { extend: "min-height", fixedValues: SIZE_KEYWORDS },
        "margin",
        "padding",
      ],
    },
    {
      name: "Typography",
      open: false,
      properties: [
        { extend: "font-family", full: true },
        "font-size",
        "font-weight",
        "letter-spacing",
        "line-height",
        { extend: "color", canRef: true },
        "text-align",
        "text-shadow",
      ],
    },
    {
      name: "Decorations",
      open: false,
      properties: [
        { extend: "background-color", canRef: true },
        "border-radius",
        "border",
        "box-shadow",
        "background",
      ],
    },
    {
      name: "Extra",
      open: false,
      properties: [
        "opacity",
        "transition",
        "transform",
        {
          type: "select",
          name: "object-fit",
          default: "fill",
          options: [
            { value: "fill", name: "Fill" },
            { value: "contain", name: "Contain" },
            { value: "cover", name: "Cover" },
            { value: "none", name: "None" },
            { value: "scale-down", name: "Scale Down" },
          ],
        },
      ],
    },
  ],
  appendTo: "",
  stylePrefix: "sm-",
  custom: false,
  hideNotStylable: true,
  highlightChanged: true,
  highlightComputed: true,
  showComputed: true,
  clearProperties: true,
  avoidComputed: ["width", "height"],
} as StyleManagerConfig;
