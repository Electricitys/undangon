import { StyleManagerConfig } from "grapesjs";

export const DEFAULT_UNDANGON_STYLE_MANAGER_CONFIG = {
  sectors: [
    {
      name: "General",
      open: false,
      properties: [
        "display",
        "float",
        "position",
        "top",
        "right",
        "left",
        "bottom",
        // Free positioning immediately creates stacking questions, and until
        // designer mode there was no control for them at all. Keep new values
        // below `OVERLAY_Z.lightbox` (40) — `overlay/layers.ts` owns the 40/50/60
        // band for the lightbox, the cover and the splash, and an element that
        // outranks them covers the thing that is meant to be covering the page.
        "z-index",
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
        "width",
        "height",
        "max-width",
        "min-height",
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
