import Anthropic from "@anthropic-ai/sdk";
import {
  assembleTemplate,
  EDITOR_SPEC,
  runtimeBlockForRole,
  validateProject,
  type ProjectProblem,
} from "@repo/editor/spec";
import type { ComponentDefinition } from "@repo/editor/blocks";
import type { ContentFieldDef } from "@repo/editor/content-fields";
import type { DesignTokens, PlannedSection } from "./brief";

/**
 * Stage ③ — the markup for one section.
 *
 * ## Why this is not structured outputs
 *
 * Everything upstream is enforced by the API: tokens and the section plan are
 * flat, so a malformed one is a retry rather than a parse. A component tree is
 * **recursive** — `components` contains components — and recursive schemas are
 * not supported. So there is no schema to enforce here, and the only honest
 * design is generate → validate → repair.
 *
 * ## Why one call per section
 *
 * A whole page in one call fails as a whole page. Per-section gives four things
 * that matter more than the extra requests: a smaller tree validates better, a
 * bad section retries alone, eight sections generate in parallel, and — the one
 * that decides the product — a later "make the cover warmer" regenerates one
 * section instead of the document.
 *
 * The four interactive roles never reach a model at all. `runtimeBlockForRole`
 * turns them into a one-line reference, which is both free and the only correct
 * answer: a generated imitation of the RSVP form would be a dead form.
 */

const MODEL = "claude-opus-5";

const client = () => new Anthropic();

/**
 * The spec is the cached prefix. It is identical on every section call, so the
 * first section pays for it and the rest read it — which is most of why
 * per-section generation is affordable.
 */
const systemFor = (tokens: DesignTokens) => [
  {
    type: "text" as const,
    text: EDITOR_SPEC,
    cache_control: { type: "ephemeral" as const },
  },
  {
    type: "text" as const,
    text: `You are writing **one section** of an invitation page — a single component
definition object, not a whole project. Return only that object as JSON.

The design system is already decided. Use it; do not invent colours or fonts:

  --bg ${tokens.palette.bg} · --surface ${tokens.palette.surface} · --ink ${tokens.palette.ink}
  --muted ${tokens.palette.muted} · --accent ${tokens.palette.accent} · --on-accent ${tokens.palette.onAccent}

  headings: ${tokens.typography.heading.family}
  body:     ${tokens.typography.body.family}

Reference colours as \`bg-[var(--surface)]\`, \`text-[var(--ink)]\` — never a hex
literal on a node. That is what lets the whole invitation be recoloured later by
editing one rule.

Content fields already declared, to bind to rather than hard-code:
${tokens.contentFields.map((f) => `  content.values.${f.name} — ${f.label}`).join("\n")}

Bind anything a couple would change. A bound node has \`editable: false\`, no
children, and a \`content\` of \`{ "type": "data-variable", "path": "…", "defaultValue": "" }\`.`,
    cache_control: { type: "ephemeral" as const },
  },
];

const extractJson = (text: string): unknown => {
  // Models fence JSON more often than not, even when told not to. Tolerating it
  // here is cheaper than spending a repair round-trip on punctuation.
  const fenced = text.match(/```(?:json)?\n([\s\S]*?)```/);
  const raw = (fenced?.[1] ?? text).trim();
  return JSON.parse(raw);
};

export type SectionResult = {
  section: ComponentDefinition;
  /** How many model calls it took. 1 means it was right first time. */
  attempts: number;
};

/**
 * Generate one section, repairing it until it passes or the budget runs out.
 *
 * Validation is done by **assembling a throwaway single-section project** and
 * running the real gates over it, rather than by inventing a second, weaker set
 * of rules for fragments. The section that passes here is the section that will
 * be in the document, checked the way the document will be.
 */
export const generateSection = async (
  planned: PlannedSection,
  tokens: DesignTokens,
  contentFields: ContentFieldDef[],
  { maxAttempts = 3 }: { maxAttempts?: number } = {},
): Promise<SectionResult> => {
  // Interactive roles are placed, never authored — no model call at all.
  const runtimeType = runtimeBlockForRole(planned.kind);
  if (runtimeType) return { section: { type: runtimeType }, attempts: 0 };

  const messages: Anthropic.MessageParam[] = [
    {
      role: "user",
      content: `Section: ${planned.kind}
Heading: ${planned.heading}
Intent: ${planned.intent}

Return one component definition object as JSON.`,
    },
  ];

  let lastProblems: ProjectProblem[] = [];

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const response = await client().messages.create({
      model: MODEL,
      max_tokens: 8000,
      system: systemFor(tokens),
      messages,
    });

    const text = response.content
      .filter((block): block is Anthropic.TextBlock => block.type === "text")
      .map((block) => block.text)
      .join("");

    let section: ComponentDefinition;
    try {
      section = extractJson(text) as ComponentDefinition;
    } catch (error) {
      lastProblems = [
        {
          gate: "envelope",
          message: `That was not valid JSON (${error instanceof Error ? error.message : String(error)}). Return only the object.`,
        },
      ];
      messages.push(
        { role: "assistant", content: text },
        { role: "user", content: lastProblems[0]!.message },
      );
      continue;
    }

    // Check it the way the finished document will be checked, by putting it in
    // one. A separate fragment-level rule set would be a second thing to keep
    // true, and the first to drift.
    const probe = assembleTemplate({
      title: tokens.title,
      palette: tokens.palette,
      fonts: [tokens.typography.heading, tokens.typography.body],
      contentFields,
      sections: [section],
    });

    lastProblems = validateProject(probe);
    if (!lastProblems.length) return { section, attempts: attempt };

    messages.push(
      { role: "assistant", content: text },
      {
        role: "user",
        content: `That section has problems. Fix all of them and return the corrected object:\n\n${lastProblems.map((p) => `- ${p.message}`).join("\n")}`,
      },
    );
  }

  throw new Error(
    `Section \`${planned.kind}\` failed after ${maxAttempts} attempts:\n${lastProblems
      .map((p) => `  - ${p.message}`)
      .join("\n")}`,
  );
};

/**
 * Every section, in parallel.
 *
 * Interactive roles resolve instantly and cost nothing, so a plan that is half
 * runtime blocks is half the work. Failures are collected rather than racing to
 * the first rejection — an operator wants to know which two sections failed, not
 * whichever lost.
 */
export const generateSections = async (
  plan: PlannedSection[],
  tokens: DesignTokens,
  contentFields: ContentFieldDef[],
): Promise<{ sections: ComponentDefinition[]; failures: string[] }> => {
  const settled = await Promise.allSettled(
    plan.map((planned) => generateSection(planned, tokens, contentFields)),
  );

  const sections: ComponentDefinition[] = [];
  const failures: string[] = [];

  settled.forEach((result, index) => {
    if (result.status === "fulfilled") sections.push(result.value.section);
    else failures.push(`${plan[index]!.kind}: ${String(result.reason)}`);
  });

  return { sections, failures };
};
