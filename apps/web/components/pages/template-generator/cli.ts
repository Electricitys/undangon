/**
 * The falsification run: `pnpm --filter web gen:brief "<look>" "<mood>" "<description>"`
 *
 * Stages ① and ② only — design tokens and a section plan. No markup, no template
 * row, nothing persisted. It exists to answer one question for roughly a dollar
 * in tokens, before the expensive half gets built:
 *
 *   > Given "elegant Javanese, sage and cream", does a model produce a palette
 *   > that passes AA and a running order a human would actually ship?
 *
 * If it does, stage ③ is engineering. If it doesn't, stop.
 *
 * A CLI rather than an endpoint on purpose. This is an experiment an operator
 * runs a handful of times while judging the output; wiring it into the panel
 * before knowing whether the output is any good would be building the second
 * thing first.
 */

import {
  generateDesignTokens,
  generateSectionPlan,
} from "./generate";
import { runtimeBlockForRole } from "@repo/editor/spec";
import type { GenerationPrompt } from "./brief";
import { resolveBackend } from "./model";

const DEFAULT_PROMPT: GenerationPrompt = {
  look: "airy, lots of whitespace, thin serif headings, muted sage and cream",
  mood: "calm, understated, modern Javanese wedding",
  description:
    "Wedding. Two names, akad at 09:00 and resepsi at 11:00, venue in Yogyakarta. Needs RSVP and a gift section.",
};

const bold = (s: string) => `\x1b[1m${s}\x1b[0m`;
const dim = (s: string) => `\x1b[2m${s}\x1b[0m`;
const red = (s: string) => `\x1b[31m${s}\x1b[0m`;
const green = (s: string) => `\x1b[32m${s}\x1b[0m`;

/** A colour swatch, so a palette can be judged in the terminal it was made in. */
const swatch = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return `\x1b[48;2;${r};${g};${b}m   \x1b[0m`;
};

const main = async () => {
  const [look, mood, description] = process.argv.slice(2);
  const prompt: GenerationPrompt =
    look && mood && description ? { look, mood, description } : DEFAULT_PROMPT;

  if (!look) {
    console.log(dim("No arguments given — using the reference brief.\n"));
  }

  const backend = resolveBackend();

  console.log(bold("Brief"));
  console.log(`  look:        ${prompt.look}`);
  console.log(`  mood:        ${prompt.mood}`);
  console.log(`  description: ${prompt.description}`);
  console.log(`  ${dim(`via ${backend.name}`)}\n`);

  // ── Stage ① ──────────────────────────────────────────────────────────────
  console.log(dim("① design tokens…"));
  const { tokens, contrast, fieldProblems } = await generateDesignTokens(
    prompt,
    backend,
  );

  console.log(`\n${bold(tokens.title)} ${dim(`(${tokens.category})`)}`);
  console.log(dim(`  ${tokens.rationale}\n`));

  console.log(bold("  Palette"));
  for (const [name, hex] of Object.entries(tokens.palette)) {
    console.log(`    ${swatch(hex)} ${name.padEnd(9)} ${hex}`);
  }

  console.log(`\n${bold("  Type")}`);
  console.log(
    `    heading  ${tokens.typography.heading.family} ${dim(`(${tokens.typography.heading.id})`)}`,
  );
  console.log(
    `    body     ${tokens.typography.body.family} ${dim(`(${tokens.typography.body.id})`)}`,
  );

  console.log(`\n${bold("  Content fields")} ${dim(`(${tokens.contentFields.length})`)}`);
  for (const field of tokens.contentFields) {
    console.log(
      `    ${field.name.padEnd(18)} ${field.control.padEnd(9)} ${dim(field.label)}`,
    );
  }

  // The gates. Reported rather than thrown so the operator sees the palette that
  // failed and can judge whether the model or the threshold is wrong.
  console.log();
  if (contrast.length) {
    console.log(red(bold("  ✗ WCAG AA contrast")));
    for (const problem of contrast) console.log(red(`    ${problem.message}`));
  } else {
    console.log(green("  ✓ palette passes WCAG AA"));
  }

  if (fieldProblems.length) {
    console.log(red(bold("  ✗ content fields")));
    for (const problem of fieldProblems) console.log(red(`    ${problem}`));
  } else {
    console.log(green("  ✓ every control/type pairing is legal"));
  }

  // ── Stage ② ──────────────────────────────────────────────────────────────
  console.log(dim("\n② section plan…\n"));
  const { plan, runtimeBlocks } = await generateSectionPlan(
    prompt,
    tokens,
    backend,
  );

  console.log(bold("  Running order"));
  plan.sections.forEach((section, index) => {
    const type = runtimeBlockForRole(section.kind);
    const marker = type ? green("▸ placed") : dim("  authored");
    console.log(
      `    ${String(index + 1).padStart(2)}. ${section.kind.padEnd(11)} ${marker}  ${section.heading}`,
    );
    console.log(`        ${dim(section.intent)}`);
  });

  if (plan.notes) console.log(`\n  ${dim(plan.notes)}`);

  console.log(
    `\n${green("  ✓")} ${runtimeBlocks.length} of ${plan.sections.length} sections are existing blocks — placed, not generated.`,
  );
  const spent = backend.cost();
  console.log(
    dim(
      `\nNothing was persisted. Run \`gen:template\` for the whole pipeline.${
        spent === null ? "" : ` Cost: $${spent.toFixed(3)}.`
      }\n`,
    ),
  );
};

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(red(`\n${message}`));
  if (/api[_ ]?key|authentication|not on PATH/i.test(message)) {
    console.error(
      dim(
        "\nEither set ANTHROPIC_API_KEY (or `ant auth login`) to use the SDK, or\ninstall the `claude` CLI to run on a Claude Code subscription.",
      ),
    );
  }
  process.exitCode = 1;
});
