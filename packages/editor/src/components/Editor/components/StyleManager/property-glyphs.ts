/**
 * The short glyph that labels — and scrubs — a style value field.
 *
 * ## Why short text rather than an icon set
 *
 * Figma's fields carry `X`, `Y`, `W`, `H` beside the value, and that glyph is the
 * drag handle. It reads as an icon but it is mostly **a one- or two-character
 * label**, which is what makes the pattern affordable: a CSS panel has forty-odd
 * properties and commissioning forty icons is a design project, whereas `T`/`R`/
 * `B`/`L` for the offsets is obvious and free.
 *
 * So: a small map where a glyph is genuinely clearer than a letter, a lucide icon
 * for the few typography metrics that have a conventional one, and a **generated
 * fallback** for everything else. Same shape and same reasoning as
 * `constants/device-icons.ts`: a property with no entry must render *something*
 * rather than crash the panel, because the sector list is configuration and can
 * grow without touching this file.
 */

import {
  ALargeSmallIcon,
  type LucideIcon,
  RotateCwIcon,
  SquareStackIcon,
  TypeIcon,
} from "lucide-react";

/** Properties where a conventional icon beats a letter. */
const ICONS: Record<string, LucideIcon> = {
  "font-size": ALargeSmallIcon,
  "line-height": TypeIcon,
  rotate: RotateCwIcon,
  "z-index": SquareStackIcon,
};

/**
 * Properties where one or two characters say it better than any icon would.
 *
 * The offsets are the reason this file exists: `T`/`R`/`B`/`L` down the side of a
 * position section is instantly readable, and four bespoke arrow icons would not
 * be an improvement on it.
 */
const LETTERS: Record<string, string> = {
  top: "T",
  right: "R",
  bottom: "B",
  left: "L",
  width: "W",
  height: "H",
  "max-width": "W↑",
  "min-width": "W↓",
  "max-height": "H↑",
  "min-height": "H↓",
  "margin-top": "T",
  "margin-right": "R",
  "margin-bottom": "B",
  "margin-left": "L",
  "padding-top": "T",
  "padding-right": "R",
  "padding-bottom": "B",
  "padding-left": "L",
  "letter-spacing": "LS",
  opacity: "%",
  order: "#",
  "flex-grow": "G",
  "flex-shrink": "S",
  "flex-basis": "B",
};

/**
 * The fallback: the initial of the property's **last** segment, upper-cased.
 *
 * The last segment rather than the first, because the first is almost always the
 * shared family name — `border-top-width` and `border-top-color` would both be
 * `B`, while `W` and `C` at least distinguish them. Two letters for a
 * hyphenated name that survives to two segments.
 */
export const fallbackGlyph = (property: string): string => {
  const parts = property.split("-").filter(Boolean);
  if (!parts.length) return "•";
  const last = parts[parts.length - 1]!;
  return last.slice(0, 1).toUpperCase();
};

/**
 * What to render in the field's handle: an icon, or a short label.
 *
 * Returns a discriminated pair rather than a component so the caller can style
 * the two cases differently — a letter wants tabular, slightly dimmer type; an
 * icon wants a size.
 */
export const glyphFor = (
  property: string,
): { icon: LucideIcon } | { text: string } => {
  const icon = ICONS[property];
  if (icon) return { icon };

  const text = LETTERS[property];
  return { text: text ?? fallbackGlyph(property) };
};
