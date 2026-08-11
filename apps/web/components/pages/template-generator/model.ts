import { spawn } from "node:child_process";
import { tmpdir } from "node:os";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";

/**
 * How a stage reaches a model.
 *
 * The stages were written against the SDK, which needs an `ANTHROPIC_API_KEY`.
 * That is the right transport for anything that ends up running server-side, but
 * it made the pipeline unrunnable for anyone holding a Claude Code subscription
 * rather than an API key — which is most people, and was in fact the reason the
 * generated output went unjudged for as long as it did.
 *
 * So the transport is now behind an interface with two implementations. The
 * prompts, the schemas and every gate are identical across both; the only thing
 * that varies is how the bytes get to the model.
 *
 * Two operations, because the stages genuinely need two:
 *
 * - `structured` — one turn, schema enforced. Stages ① and ②.
 * - `converse` — multi-turn, free text. Stage ③, whose repair loop hands the
 *   model its own rejected output back.
 */

/** The model. Not configurable by accident — a downgrade here is a quality cliff. */
export const MODEL = "claude-opus-5";

/**
 * A system block. `cache` marks the stable prefix — honoured by the SDK, and
 * ignored by the CLI, which manages its own caching and exposes no control over
 * it. Nothing downstream depends on caching for correctness.
 */
export type SystemBlock = { text: string; cache?: boolean };

export type Turn = { role: "user" | "assistant"; content: string };

export type StructuredRequest<T> = {
  system: string;
  user: string;
  maxTokens: number;
  schema: z.ZodType<T>;
};

export type ConverseRequest = {
  system: SystemBlock[];
  messages: Turn[];
  maxTokens: number;
};

export type ModelBackend = {
  readonly name: string;
  structured<T>(request: StructuredRequest<T>): Promise<T>;
  converse(request: ConverseRequest): Promise<string>;
  /** USD spent so far, when the transport reports it. `null` when it does not. */
  cost(): number | null;
};

// --- The SDK ---------------------------------------------------------------

/**
 * Direct API access. Enforces structured output at the API, which is strictly
 * stronger than validating a response after the fact, and is the transport a
 * server-side generator would eventually use.
 */
export const sdkBackend = (): ModelBackend => {
  // Resolves ANTHROPIC_API_KEY, ANTHROPIC_AUTH_TOKEN, or an `ant auth login`
  // profile — so a zero-arg construction is correct and a key is never inlined.
  const client = new Anthropic();

  return {
    name: "sdk",

    async structured<T>({ system, user, maxTokens, schema }: StructuredRequest<T>) {
      const response = await client.messages.parse({
        model: MODEL,
        max_tokens: maxTokens,
        // `thinking` is deliberately absent. On Claude Opus 5 adaptive thinking
        // is the default, so omitting it is equivalent to asking for it — and
        // the SDK's non-beta typings still only admit the older
        // `enabled`/`disabled` literals, so spelling it out would not compile.
        system: [
          { type: "text", text: system, cache_control: { type: "ephemeral" } },
        ],
        messages: [{ role: "user", content: user }],
        output_config: { format: zodOutputFormat(schema) },
      });

      const parsed = response.parsed_output as T | null | undefined;
      if (!parsed) throw new Error("Model returned no parseable output.");
      return parsed;
    },

    async converse({ system, messages, maxTokens }: ConverseRequest) {
      const response = await client.messages.create({
        model: MODEL,
        max_tokens: maxTokens,
        system: system.map((block) => ({
          type: "text" as const,
          text: block.text,
          ...(block.cache
            ? { cache_control: { type: "ephemeral" as const } }
            : {}),
        })),
        messages: messages.map((turn) => ({
          role: turn.role,
          content: turn.content,
        })),
      });

      return response.content
        .filter((block): block is Anthropic.TextBlock => block.type === "text")
        .map((block) => block.text)
        .join("");
    },

    // Deliberately not derived from token counts: that would mean hard-coding a
    // price table, which goes stale silently and is worse than saying nothing.
    cost: () => null,
  };
};

// --- The Claude CLI --------------------------------------------------------

/** The envelope `--output-format json` prints. Only the fields we rely on. */
type CliEnvelope = {
  is_error?: boolean;
  result?: string;
  structured_output?: unknown;
  total_cost_usd?: number;
  subtype?: string;
};

/**
 * Everything that makes a run reproducible rather than a reflection of whoever's
 * machine it is on.
 *
 * - `--tools ""` — this is a model call, not an agent. Nothing here wants a
 *   filesystem, and a section writer that decided to go read the repo would be
 *   generating from the wrong context entirely.
 * - `--safe-mode` — no skills, plugins, hooks or MCP servers. The operator's
 *   local configuration must not change what a template looks like.
 * - `--no-session-persistence` — a generation run is not a conversation anyone
 *   resumes, and eight sections would leave eight transcripts.
 */
const BASE_ARGS = [
  "--print",
  "--model",
  MODEL,
  "--tools",
  "",
  "--safe-mode",
  "--no-session-persistence",
  "--output-format",
  "json",
];

/**
 * Run one `claude -p` and return its envelope.
 *
 * The prompt goes over stdin rather than argv: system prompts here reach 13KB
 * (the whole editor spec) and a section repair turn carries a rejected component
 * tree, so argv is the wrong channel even where it would technically fit.
 *
 * `cwd` is a temp directory on purpose. Run from the repo, the CLI discovers
 * `CLAUDE.md` and injects it — so the generator would be reading this project's
 * contributor guidance as context for designing a wedding invitation.
 */
const runCli = (args: string[], prompt: string): Promise<CliEnvelope> =>
  new Promise((resolve, reject) => {
    const child = spawn("claude", [...BASE_ARGS, ...args], {
      cwd: tmpdir(),
      stdio: ["pipe", "pipe", "pipe"],
    });

    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk: Buffer) => (stdout += chunk.toString()));
    child.stderr.on("data", (chunk: Buffer) => (stderr += chunk.toString()));

    child.on("error", (error: NodeJS.ErrnoException) =>
      reject(
        new Error(
          error.code === "ENOENT"
            ? "The `claude` CLI is not on PATH. Install it, or set ANTHROPIC_API_KEY to use the SDK instead."
            : `Could not run \`claude\`: ${error.message}`,
        ),
      ),
    );

    child.on("close", (code) => {
      if (code !== 0) {
        reject(
          new Error(
            `\`claude\` exited ${code}.\n${stderr.trim() || stdout.trim()}`,
          ),
        );
        return;
      }
      try {
        resolve(JSON.parse(stdout) as CliEnvelope);
      } catch {
        reject(
          new Error(
            `Could not parse the CLI's JSON envelope:\n${stdout.slice(0, 2000)}`,
          ),
        );
      }
    });

    child.stdin.end(prompt);
  });

/**
 * Prior turns, rendered into one prompt.
 *
 * `claude -p` takes a single prompt, and resuming a session to add a turn would
 * mean managing session ids for a three-attempt repair loop. Flattening keeps
 * the whole exchange — the model still sees what it wrote and what was wrong
 * with it, which is the only part the repair loop depends on.
 */
const flatten = (messages: Turn[]): string => {
  if (messages.length === 1) return messages[0]!.content;
  return messages
    .map((turn) =>
      turn.role === "user"
        ? `## Request\n\n${turn.content}`
        : `## Your previous answer\n\n${turn.content}`,
    )
    .join("\n\n");
};

/**
 * The user's own Claude Code CLI, driven non-interactively.
 *
 * Structured output is enforced by `--json-schema`, which is the CLI's
 * equivalent of `output_config.format` — so stages ① and ② are as strongly
 * constrained here as on the SDK path. The result is validated through zod again
 * regardless, because a gate that trusts its input is not a gate.
 */
export const cliBackend = (): ModelBackend => {
  let spent = 0;

  const run = async (args: string[], prompt: string) => {
    const envelope = await runCli(args, prompt);
    if (typeof envelope.total_cost_usd === "number") {
      spent += envelope.total_cost_usd;
    }
    if (envelope.is_error) {
      throw new Error(
        `The CLI reported an error (${envelope.subtype ?? "unknown"}): ${envelope.result ?? ""}`,
      );
    }
    return envelope;
  };

  return {
    name: "claude-cli",

    async structured<T>({ system, user, schema }: StructuredRequest<T>) {
      // `$schema` is metadata about the dialect, not a constraint, and the CLI
      // has no reason to accept it.
      const jsonSchema = z.toJSONSchema(schema, { io: "output" }) as Record<
        string,
        unknown
      >;
      delete jsonSchema.$schema;

      const envelope = await run(
        ["--system-prompt", system, "--json-schema", JSON.stringify(jsonSchema)],
        user,
      );

      if (envelope.structured_output === undefined) {
        throw new Error(
          `The CLI returned no structured output.\n${(envelope.result ?? "").slice(0, 1000)}`,
        );
      }
      return schema.parse(envelope.structured_output);
    },

    async converse({ system, messages }: ConverseRequest) {
      const envelope = await run(
        ["--system-prompt", system.map((block) => block.text).join("\n\n")],
        flatten(messages),
      );
      return envelope.result ?? "";
    },

    cost: () => spent,
  };
};

// --- Choosing one ----------------------------------------------------------

let shared: ModelBackend | undefined;

/**
 * The SDK when there is a key, the CLI otherwise. `GEN_BACKEND=sdk|cli` forces it.
 *
 * Key first because it is the explicit choice: someone who exported one meant to
 * use it. Falling back to the CLI rather than failing is what makes the pipeline
 * runnable on a subscription, which is the common case for an operator.
 *
 * Memoised so a run reports one cost total rather than one per stage.
 */
export const resolveBackend = (): ModelBackend => {
  if (shared) return shared;

  const forced = process.env.GEN_BACKEND;
  if (forced && forced !== "sdk" && forced !== "cli") {
    throw new Error(`GEN_BACKEND must be \`sdk\` or \`cli\`, not \`${forced}\`.`);
  }

  const hasKey = !!(
    process.env.ANTHROPIC_API_KEY ?? process.env.ANTHROPIC_AUTH_TOKEN
  );
  const useSdk = forced ? forced === "sdk" : hasKey;

  shared = useSdk ? sdkBackend() : cliBackend();
  return shared;
};
