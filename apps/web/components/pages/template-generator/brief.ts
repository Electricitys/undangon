import { z } from "zod";
import {
  BLOCK_ROLE_LABELS,
  TEMPLATE_CATEGORY_OPTIONS,
} from "@/components/constants";

/**
 * The two artifacts a model produces *before* any markup exists.
 *
 * Both are deliberately **flat and enum-constrained**, which is what makes them a
 * clean fit for structured outputs: the API can enforce the shape, so a malformed
 * brief is a retry rather than a parse. That is not true of the page tree — a
 * component's `components` contains components, and recursive schemas are not
 * supported — so stage 3 has to validate-and-repair instead. Doing the cheap,
 * enforceable half first is the point of splitting them.
 *
 * It is also the falsification step. Tokens and a section plan cost a few
 * thousand tokens; if a model cannot produce a sane palette and a sensible
 * running order for "elegant Javanese, sage and cream", nothing downstream is
 * worth building.
 */

/**
 * Section kinds are `blocks.role`, not a new vocabulary.
 *
 * The marketplace already has a taxonomy for "what kind of section is this"
 * (`BLOCK_ROLES` in the API, `BLOCK_ROLE_LABELS` here). Reusing it means a
 * generated plan and a designer's block library describe the same thing the same
 * way — and it is how `runtimeBlockForRole` knows which sections are placed
 * rather than authored.
 */
export const SECTION_KINDS = Object.keys(BLOCK_ROLE_LABELS) as [
  string,
  ...string[],
];

/**
 * Categories are `templates.category`, for the same reason — and now with teeth.
 *
 * Once a generated template is persisted, this value goes straight into a
 * Postgres enum column. Hand-copying the list would put a third copy beside
 * `TEMPLATE_CATEGORIES` and its web mirror, and the copy that drifts is always
 * the one nobody is looking at; the failure would be a 500 at write time, long
 * after the tokens looked fine.
 */
export const TEMPLATE_CATEGORIES = TEMPLATE_CATEGORY_OPTIONS.map(
  (option) => option.value,
) as [string, ...string[]];

/** Hex, because everything downstream measures contrast on it. */
const hexColour = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/, "must be a 6-digit hex colour like #A3B18A");

/**
 * Six tokens, emitted once into a `:root` rule and referenced everywhere.
 *
 * Named by role rather than by colour (`ink`, not `darkBrown`) so the model
 * commits to *what each one is for* before picking a value — which is what keeps
 * a palette usable rather than merely pretty, and what lets the whole design be
 * recoloured by editing one rule.
 */
export const PaletteSchema = z.object({
  bg: hexColour.describe("Page background. The largest area; keep it calm."),
  surface: hexColour.describe("Cards and raised panels, against `bg`."),
  ink: hexColour.describe("Body text. Must reach 4.5:1 on both bg and surface."),
  muted: hexColour.describe("Secondary text. Also 4.5:1 — it is still text."),
  accent: hexColour.describe("Buttons, rules, small marks. 3:1 on bg."),
  onAccent: hexColour.describe("Text on an accent fill. 4.5:1 on accent."),
});

/**
 * A Fontsource family. `id` is the slug and is **required** — without it no
 * `@font-face` is emitted and the page silently falls back to a system font.
 */
export const FontSchema = z.object({
  id: z
    .string()
    .regex(/^[a-z0-9-]+$/, "the Fontsource slug: lowercase, hyphenated")
    .describe("Fontsource id, e.g. `cormorant-garamond`."),
  family: z.string().describe("CSS family name, e.g. `Cormorant Garamond`."),
  category: z.enum(["serif", "sans-serif", "display", "handwriting", "monospace"]),
});

export const TypographySchema = z.object({
  heading: FontSchema.describe("Display face. Used for names and section titles."),
  body: FontSchema.describe("Reading face. Must be legible at 14px on a phone."),
});

/**
 * A field the customer will fill in.
 *
 * `control` and `type` are separate enums rather than one, because the pairing is
 * fixed and validating it afterwards gives a far better repair message than a
 * union would give a schema error.
 */
export const ContentFieldSchema = z.object({
  name: z
    .string()
    .regex(/^[A-Za-z_][A-Za-z0-9_]*$/, "a plain identifier — no dots or dashes"),
  label: z.string(),
  control: z.enum([
    "text",
    "textarea",
    "image",
    "color",
    "url",
    "select",
    "number",
    "boolean",
    "date",
    "datetime",
  ]),
  type: z.enum(["string", "number", "boolean", "date"]),
  placeholder: z
    .string()
    .describe("An obviously fictional example value. Never a real person."),
  group: z.string().describe("Form section heading, e.g. `Couple` or `Venue`."),
});

/** Stage ① — the design system, before any markup exists. */
export const DesignTokensSchema = z.object({
  title: z.string().describe("A short name for the template, not the couple."),
  category: z.enum(TEMPLATE_CATEGORIES),
  rationale: z
    .string()
    .describe("One or two sentences on why this palette and pairing fit the brief."),
  palette: PaletteSchema,
  typography: TypographySchema,
  contentFields: z
    .array(ContentFieldSchema)
    .describe("Everything a customer would want to change. Usually 6–12."),
});

export type DesignTokens = z.infer<typeof DesignTokensSchema>;

/** One entry in the running order. */
export const PlannedSectionSchema = z.object({
  kind: z.enum(SECTION_KINDS).describe("A block role."),
  heading: z.string().describe("The section's visible heading, in Indonesian."),
  intent: z
    .string()
    .describe("One line on what this section is for. Guides stage ③."),
});

/** Stage ② — the running order, reviewed by a human before anything is generated. */
export const SectionPlanSchema = z.object({
  sections: z
    .array(PlannedSectionSchema)
    .describe("Top to bottom. Usually 6–9. A cover belongs first."),
  notes: z
    .string()
    .describe("Anything the section writers should know about tone or motif."),
});

export type SectionPlan = z.infer<typeof SectionPlanSchema>;
export type PlannedSection = z.infer<typeof PlannedSectionSchema>;

/** What the operator types. */
export type GenerationPrompt = {
  /** Visual direction — "airy, thin serif headings, muted sage and cream". */
  look: string;
  /** Tone — "calm, understated, modern Javanese wedding". */
  mood: string;
  /** Structure — the event, and which sections it needs. */
  description: string;
};
