/**
 * Contrast checking for a generated palette.
 *
 * `/accessibility` commits publicly to **WCAG 2.2 Level AA**, and names contrast
 * specifically. A generator that emits a pretty sage-on-cream palette at 2.9:1
 * turns that commitment into a misrepresentation — at scale, and without anybody
 * noticing, because a low-contrast invitation looks *tasteful* right up until
 * somebody tries to read it on a phone in daylight.
 *
 * So this is a gate, not a lint. A model is very good at picking colours that
 * feel right together and quite bad at knowing whether they pass; the fix is to
 * measure and hand the failures back rather than to ask it to be careful.
 *
 * Pure and dependency-free, like the rest of `spec/`.
 */

/** The six tokens every generated palette defines. */
export type Palette = {
  bg: string;
  surface: string;
  ink: string;
  muted: string;
  accent: string;
  onAccent: string;
};

const HEX = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

/** Whether a string is a hex colour this module can measure. */
export const isHexColour = (value: unknown): value is string =>
  typeof value === "string" && HEX.test(value);

const toRgb = (hex: string): [number, number, number] => {
  const raw = hex.slice(1);
  const full =
    raw.length === 3
      ? raw
          .split("")
          .map((c) => c + c)
          .join("")
      : raw;
  return [
    parseInt(full.slice(0, 2), 16),
    parseInt(full.slice(2, 4), 16),
    parseInt(full.slice(4, 6), 16),
  ];
};

/** Per WCAG's sRGB definition — the gamma step is not optional. */
const channelLuminance = (value: number): number => {
  const c = value / 255;
  return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
};

/** WCAG relative luminance, 0 (black) to 1 (white). */
export const relativeLuminance = (hex: string): number => {
  const [r, g, b] = toRgb(hex);
  return (
    0.2126 * channelLuminance(r!) +
    0.7152 * channelLuminance(g!) +
    0.0722 * channelLuminance(b!)
  );
};

/** WCAG contrast ratio, 1 (identical) to 21 (black on white). Order-insensitive. */
export const contrastRatio = (a: string, b: string): number => {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  const [lighter, darker] = la > lb ? [la, lb] : [lb, la];
  return (lighter! + 0.05) / (darker! + 0.05);
};

/**
 * The pairs that have to pass, and at what threshold.
 *
 * `accent` on `bg` is held to 3:1 rather than 4.5:1 because it is a UI accent —
 * a rule, an icon, a large display number — not body copy. Everything that
 * carries running text is held to the full 4.5:1.
 */
const REQUIRED_PAIRS: readonly {
  foreground: keyof Palette;
  background: keyof Palette;
  minimum: number;
  what: string;
}[] = [
  { foreground: "ink", background: "bg", minimum: 4.5, what: "body text on the page" },
  { foreground: "ink", background: "surface", minimum: 4.5, what: "body text on a card" },
  { foreground: "muted", background: "bg", minimum: 4.5, what: "secondary text on the page" },
  { foreground: "muted", background: "surface", minimum: 4.5, what: "secondary text on a card" },
  { foreground: "onAccent", background: "accent", minimum: 4.5, what: "text on an accent button" },
  { foreground: "accent", background: "bg", minimum: 3, what: "accent marks against the page" },
];

export type PaletteProblem = {
  /** Human-readable, and written to be handed straight back to the model. */
  message: string;
  foreground: keyof Palette;
  background: keyof Palette;
  ratio: number;
  minimum: number;
};

const round = (n: number) => Math.round(n * 100) / 100;

/**
 * Every AA failure in a palette, with the numbers.
 *
 * Returns a list rather than a boolean so a repair prompt can name each pair and
 * its shortfall — "muted on bg is 2.8:1, needs 4.5:1" is something a model can
 * act on; "palette failed contrast" is not.
 *
 * A malformed or missing colour is reported as a problem rather than throwing,
 * because this sits on a generation path where every failure is a retry.
 */
export const paletteProblems = (palette: Partial<Palette>): PaletteProblem[] => {
  const problems: PaletteProblem[] = [];

  for (const { foreground, background, minimum, what } of REQUIRED_PAIRS) {
    const fg = palette[foreground];
    const bg = palette[background];

    if (!isHexColour(fg) || !isHexColour(bg)) {
      problems.push({
        message: `\`${foreground}\` or \`${background}\` is not a hex colour (got ${JSON.stringify(fg)} and ${JSON.stringify(bg)}).`,
        foreground,
        background,
        ratio: 0,
        minimum,
      });
      continue;
    }

    const ratio = contrastRatio(fg, bg);
    if (ratio < minimum) {
      problems.push({
        message: `${what}: \`${foreground}\` (${fg}) on \`${background}\` (${bg}) is ${round(ratio)}:1, needs ${minimum}:1. Darken \`${foreground}\` or lighten \`${background}\`.`,
        foreground,
        background,
        ratio: round(ratio),
        minimum,
      });
    }
  }

  return problems;
};
