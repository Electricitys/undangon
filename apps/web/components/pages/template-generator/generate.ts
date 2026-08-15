import {
  paletteProblems,
  runtimeBlockForRole,
  RUNTIME_BLOCK_FOR_ROLE,
  type PaletteProblem,
} from "@repo/editor/spec";
import { CONTENT_FIELD_CONTROLS } from "@repo/editor/content-fields";
import {
  DesignTokensSchema,
  SectionPlanSchema,
  type DesignTokens,
  type GenerationPrompt,
  type SectionPlan,
} from "./brief";
import { resolveBackend, type ModelBackend } from "./model";

/**
 * Stages ① and ② of the template generator: design tokens, then a section plan.
 *
 * No markup is produced here, and that is the point. Both artifacts are flat, so
 * structured outputs can *enforce* their shape — a malformed one is a retry, not
 * a parse. The page tree cannot be enforced that way (it is recursive, and
 * recursive schemas are unsupported), so it gets a validate-and-repair loop in a
 * later stage. Running the enforceable half first means the premise can be
 * falsified for a few thousand tokens instead of a few hundred thousand.
 *
 * The palette is checked against WCAG AA **here**, before anything is built on
 * it, because `/accessibility` commits to AA publicly and a low-contrast palette
 * propagates into every section downstream.
 */

/**
 * Shared across both calls so the second one reads the first's cache.
 *
 * Everything stable lives here and everything per-request lives in the user turn,
 * which is the whole discipline of prompt caching: a byte of drift in this string
 * invalidates the prefix for every later call.
 */
const HOUSE_STYLE = `You design digital wedding and event invitations for the Indonesian market.

Read this before anything else:
- The reader is on a phone, on mobile data, often outdoors. Legibility beats mood.
- Copy is in **Bahasa Indonesia** unless the brief says otherwise. Use the register
  an Indonesian invitation actually uses — "Kepada Yth.", "Akad Nikah", "Resepsi".
- Never invent a real person. Placeholder names are obviously fictional
  ("Ayu & Bima"), never scraped from anywhere.
- Avoid generic AI aesthetics: no purple gradients, no Inter/Roboto/Arial, no
  cookie-cutter card grids. Pick something with a point of view.`;

const controlTable = CONTENT_FIELD_CONTROLS.map(
  (c) => `  ${c.value} → ${c.type}`,
).join("\n");

const userTurn = ({ look, mood, description }: GenerationPrompt) =>
  `Look: ${look}\nMood: ${mood}\nDescription: ${description}`;

export type TokensResult = {
  tokens: DesignTokens;
  /** AA failures. Empty on success; each one names the pair and the shortfall. */
  contrast: PaletteProblem[];
  /** Field definitions whose `control`/`type` pairing is illegal. */
  fieldProblems: string[];
};

/**
 * Stage ① — the design system.
 *
 * Returns problems rather than throwing on them: an operator wants to see the
 * palette that failed, and a repair prompt needs the numbers.
 */
export const generateDesignTokens = async (
  prompt: GenerationPrompt,
  backend: ModelBackend = resolveBackend(),
): Promise<TokensResult> => {
  const system = `${HOUSE_STYLE}

You are producing a **design system only** — no layout, no markup, no copy beyond
headings. Six colour tokens, two font families, and the content fields the
customer will fill in.

Colour tokens are named by role, so decide what each is *for* before picking it:
- These are checked against WCAG 2.2 AA and rejected if they fail. \`ink\` and
  \`muted\` need 4.5:1 against both \`bg\` and \`surface\`; \`onAccent\` needs 4.5:1 on
  \`accent\`; \`accent\` needs 3:1 on \`bg\`.
- A palette that looks tasteful in a swatch and fails on a phone in daylight is
  the single commonest failure. Err darker on text.

Fonts must exist on Fontsource, and \`id\` is the slug (\`cormorant-garamond\`).
Two families at most: one display, one readable.

Content fields are what makes a template usable by someone who cannot drive an
editor — declare one for everything a couple would change (names, dates, times,
venue, cover photo). \`control\` and \`type\` must pair exactly:
${controlTable}`;

  const tokens = await backend.structured({
    system,
    user: userTurn(prompt),
    maxTokens: 8000,
    schema: DesignTokensSchema,
  });

  // The control/type pairing is fixed, and a schema union would report it as a
  // shape error rather than as the specific, fixable mistake it is.
  const fieldProblems = tokens.contentFields.flatMap((field) => {
    const control = CONTENT_FIELD_CONTROLS.find((c) => c.value === field.control);
    if (!control) return [`\`${field.name}\`: unknown control \`${field.control}\`.`];
    if (control.type !== field.type) {
      return [
        `\`${field.name}\`: control \`${field.control}\` stores \`${control.type}\`, not \`${field.type}\`.`,
      ];
    }
    return [];
  });

  return {
    tokens,
    contrast: paletteProblems(tokens.palette),
    fieldProblems,
  };
};

export type PlanResult = {
  plan: SectionPlan;
  /** Sections that will be placed as a runtime block rather than authored. */
  runtimeBlocks: { kind: string; type: string }[];
};

/**
 * The section kinds a model must not author, read off the role map itself.
 *
 * Hardcoded as "Four kinds … cover, rsvp, wishes, gift" until the map grew to eight, at
 * which point the prompt was quietly wrong and the model was being invited to write a
 * countdown out of static markup. Derived now, so it cannot drift again.
 */
const PLACED_KINDS = Object.keys(RUNTIME_BLOCK_FOR_ROLE)
  .map((role) => `\`${role}\``)
  .join(", ");

/**
 * Stage ② — the running order.
 *
 * The human review point. It is cheap, it is instant, and confirming the shape of
 * a page before eight sections are generated is far better than regenerating
 * them because the order was wrong.
 */
export const generateSectionPlan = async (
  prompt: GenerationPrompt,
  tokens: DesignTokens,
  backend: ModelBackend = resolveBackend(),
): Promise<PlanResult> => {
  const system = `${HOUSE_STYLE}

You are producing a **running order** for one invitation page — top to bottom.
No markup, no styling; just which sections exist, in what order, and why.

These kinds are **not authored** — they are existing interactive components that
get placed whole, already styled and wired: ${PLACED_KINDS}.
Include them where they belong and give them a heading; do not describe their
insides.

A \`cover\` belongs first when the invitation has one. Six to nine sections is
usually right — an invitation is scrolled on a phone, not explored.`;

  const plan = await backend.structured({
    system,
    user: `${userTurn(prompt)}

The design system already chosen (for tone, not for you to restate):
${tokens.rationale}
Title: ${tokens.title} · Category: ${tokens.category}
Fields the customer will fill: ${tokens.contentFields.map((f) => f.name).join(", ")}`,
    maxTokens: 4000,
    schema: SectionPlanSchema,
  });

  const runtimeBlocks = plan.sections.flatMap((section) => {
    const type = runtimeBlockForRole(section.kind);
    return type ? [{ kind: section.kind, type }] : [];
  });

  return { plan, runtimeBlocks };
};
