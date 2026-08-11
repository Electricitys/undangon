/**
 * The full pipeline: `pnpm --filter web gen:template "<look>" "<mood>" "<desc>"`
 *
 * Stages ① → ④. Design tokens, a section plan, per-section markup in parallel,
 * then deterministic assembly and the gauntlet. Writes the resulting
 * `ProjectData` to a file and stops.
 *
 * **Persisting is opt-in.** Without `--persist` a run writes the `ProjectData` to
 * a file and stops, which is still the right default: a generator that writes
 * rows before anyone has looked at its output builds a catalog nobody vetted.
 * With `--persist` it creates a `private` platform template — see `persist.ts`
 * for how each provenance rule is enforced. Nothing here can publish.
 */

import { writeFileSync } from "node:fs";
import { assembleTemplate } from "@repo/editor/spec";
import type { ContentFieldDef } from "@repo/editor/content-fields";
import { generateDesignTokens, generateSectionPlan } from "./generate";
import { generateSections } from "./section";
import { runGauntlet } from "./gauntlet";
import type { GenerationPrompt } from "./brief";
import { MODEL, resolveBackend } from "./model";
import { persistTemplate } from "./persist";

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

const main = async () => {
  const argv = process.argv.slice(2);
  const persist = argv.includes("--persist");
  const [look, mood, description] = argv.filter((arg) => !arg.startsWith("--"));
  const prompt: GenerationPrompt =
    look && mood && description ? { look, mood, description } : DEFAULT_PROMPT;

  const backend = resolveBackend();
  console.log(dim(`via ${backend.name}\n`));

  console.log(dim("① design tokens…"));
  const { tokens, contrast, fieldProblems } = await generateDesignTokens(
    prompt,
    backend,
  );

  // Both are hard gates. Contrast especially: `/accessibility` commits to AA
  // publicly, and a bad palette propagates into every section below.
  if (contrast.length || fieldProblems.length) {
    console.error(red("\nDesign tokens failed their gates:"));
    for (const p of contrast) console.error(red(`  ${p.message}`));
    for (const p of fieldProblems) console.error(red(`  ${p}`));
    console.error(dim("\nRe-run. Repair loops are not built for stage ① yet."));
    process.exitCode = 1;
    return;
  }
  console.log(green(`  ✓ ${tokens.title} — palette passes AA`));

  console.log(dim("\n② section plan…"));
  const { plan, runtimeBlocks } = await generateSectionPlan(
    prompt,
    tokens,
    backend,
  );
  console.log(
    green(
      `  ✓ ${plan.sections.length} sections, ${runtimeBlocks.length} of them existing blocks`,
    ),
  );

  const contentFields = tokens.contentFields as unknown as ContentFieldDef[];

  console.log(dim("\n③ section markup (parallel)…"));
  const { sections, failures } = await generateSections(
    plan.sections,
    tokens,
    contentFields,
    backend,
  );

  if (failures.length) {
    console.error(red(`\n${failures.length} section(s) could not be repaired:`));
    for (const failure of failures) console.error(red(`  ${failure}`));
    process.exitCode = 1;
    return;
  }
  console.log(green(`  ✓ ${sections.length} sections`));

  console.log(dim("\n④ assemble + gauntlet…"));
  const project = assembleTemplate({
    title: tokens.title,
    palette: tokens.palette,
    fonts: [tokens.typography.heading, tokens.typography.body],
    contentFields,
    sections,
  });

  const { problems, html, css } = runGauntlet(project);
  if (problems.length) {
    console.error(red("\nThe assembled project failed the gauntlet:"));
    for (const p of problems) console.error(red(`  [${p.gate}] ${p.message}`));
    process.exitCode = 1;
    return;
  }

  console.log(
    green(
      `  ✓ renders — ${html!.length.toLocaleString()} bytes of HTML, ${css!.length.toLocaleString()} of CSS`,
    ),
  );

  // Always written, even when persisting: the file is what an operator opens to
  // judge the output, and a failed write to the API should not lose the run.
  const out = `generated-${Date.now()}.json`;
  writeFileSync(out, JSON.stringify(project, null, 2));
  console.log(`\n${bold("Wrote")} ${out}`);

  if (persist) {
    console.log(dim("\n⑤ persisting…"));
    const row = await persistTemplate({
      project,
      tokens,
      prompt,
      transport: backend.name,
      model: MODEL,
    });
    console.log(
      green(
        `  ✓ template #${row.id} — ${row.title} ${dim(`(${row.slug}, ${row.visibility})`)}`,
      ),
    );
    console.log(
      dim(
        "\nPlatform template, private, unreviewed. It is not in the catalog and\n" +
          "nothing here can put it there — publishing is a human decision.",
      ),
    );
  } else {
    console.log(
      dim(
        "Nothing persisted. Load it in the editor and judge it, or re-run with --persist.",
      ),
    );
  }

  const spent = backend.cost();
  if (spent !== null) console.log(dim(`\nCost: $${spent.toFixed(2)}.`));
  console.log();
};

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(red(`\n${message}`));
  // GEN_API_KEY has its own instructions in the thrown message, so don't bury it
  // under advice about a model transport it has nothing to do with.
  if (
    !/GEN_API/.test(message) &&
    /api[_ ]?key|authentication|not on PATH/i.test(message)
  ) {
    console.error(
      dim(
        "\nEither set ANTHROPIC_API_KEY (or `ant auth login`) to use the SDK, or\ninstall the `claude` CLI to run on a Claude Code subscription.",
      ),
    );
  }
  process.exitCode = 1;
});
