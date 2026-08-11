import type { AssembledProject } from "@repo/editor/spec";
import type { DesignTokens, GenerationPrompt } from "./brief";

/**
 * Writing a generated template down.
 *
 * Deliberately the last thing built, and deliberately opt-in (`--persist`): a
 * generator that writes rows before anyone has looked at its output produces a
 * catalog nobody vetted, which is the exact failure the provenance rules exist to
 * prevent.
 *
 * ## The provenance rules, and where each one is enforced
 *
 * From `ai-template-seeding.md` §Provenance — a generated template is a *platform*
 * template, never a designer's work:
 *
 * | rule | how |
 * |---|---|
 * | `private` first | `visibility` is never sent; the column defaults to `private` |
 * | owned by the platform space | the `keys` row's `owner` — `attachTeamBeforeChange` files it in that account's personal space |
 * | labelled a platform template | the `ai-generated` and `platform` tags, and `meta.generator` |
 * | human review before publish | nothing here can publish. `PATCH /templates/publish/:id` is the only writer of `visibility`, and it is not called |
 * | obviously fictional names | stage ①'s house style; the placeholders live in `contentFields`, not in prose |
 *
 * ## Why two requests
 *
 * The project JSON goes through `PATCH /update-template/:id` rather than into the
 * create body, because **that endpoint is where `assertNoHtmlStringsInPages`
 * lives** — a plain `POST /api/templates` writes `data` with no such check
 * (`TemplateDataSchema` types `pages` as `array<object>` and catches nothing).
 *
 * The gauntlet already ran locally, so this is belt-and-braces. But a generator
 * that reached the database by a route the editor cannot use would be a second
 * write path to keep honest, and the first to rot. It gets no privilege a
 * designer's editor does not have.
 */

/** Tags that make the origin of this row legible without opening `meta`. */
const PROVENANCE_TAGS = ["template", "platform", "ai-generated"];

export type PersistInput = {
  project: AssembledProject;
  tokens: DesignTokens;
  prompt: GenerationPrompt;
  /** Which transport produced it — `sdk` or `claude-cli`. */
  transport: string;
  model: string;
};

export type PersistedTemplate = {
  id: number;
  slug: string;
  title: string;
  visibility: string;
};

const baseUrl = () => {
  const url = process.env.GEN_API_URL || process.env.SERVER_URL;
  if (!url) {
    throw new Error(
      "Set GEN_API_URL (or SERVER_URL) to the Payload API root, e.g. http://localhost:3001/api",
    );
  }
  return url.replace(/\/$/, "");
};

/**
 * The credential is its own variable, not the web app's `SERVER_API_KEY`.
 *
 * They authenticate as different accounts on purpose. A key resolves to the user
 * that owns it, so this one decides which account ends up owning every generated
 * template — that is a provenance decision, and conflating it with the web app's
 * service credential would make it an accident of configuration.
 *
 * It is a row in the platform's own `keys` collection, not `users.apiKey`: a key
 * there is named, owned and independently revocable, so the generator's
 * credential can be withdrawn without touching the operator account it acts as.
 * `apps/api/src/seeds/keys.ts` provisions one for `sys-admin` at boot.
 */
const apiKey = () => {
  const key = process.env.GEN_API_KEY;
  if (!key) {
    throw new Error(
      "Set GEN_API_KEY to a key from the `keys` collection.\n" +
        "It must be owned by the platform operator account (`sys-admin`), not a designer:\n" +
        "generated templates are platform templates and must never be attributed to a designer.\n" +
        "The API seeds one at boot — see SEED_GENERATOR_API_KEY in apps/api/.env.example.",
    );
  }
  return key;
};

const request = async (path: string, init: RequestInit) => {
  const response = await fetch(`${baseUrl()}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      // `keys`, not `users`: the collection slug picks the auth strategy, and
      // this credential lives in the platform's own key collection.
      Authorization: `keys API-Key ${apiKey()}`,
      ...init.headers,
    },
  });

  const body = await response.text();
  if (!response.ok) {
    // The update endpoint answers an HTML-string tree with a 400 naming the
    // offending node, which is the whole reason the data goes through it —
    // surfacing the body verbatim is what makes that message worth having.
    throw new Error(`${init.method} ${path} → ${response.status}\n${body}`);
  }

  return JSON.parse(body) as Record<string, unknown>;
};

/**
 * Create the row, then fill in its project JSON.
 *
 * `generatedAt` is stamped here rather than threaded in: this is the moment the
 * template starts existing, and it is the only timestamp anyone reviewing the
 * catalog would mean.
 */
export const persistTemplate = async ({
  project,
  tokens,
  prompt,
  transport,
  model,
}: PersistInput): Promise<PersistedTemplate> => {
  const meta = {
    generator: {
      version: 1,
      generatedAt: new Date().toISOString(),
      model,
      transport,
      brief: prompt,
      rationale: tokens.rationale,
      /**
       * Both false-by-default and both meaningful. `platformTemplate` is the
       * claim the provenance rules turn on; `reviewed` is the one a publish flow
       * should refuse to ignore, and it is false because nothing has looked at
       * this yet.
       */
      platformTemplate: true,
      reviewed: false,
    },
  };

  // `visibility` is deliberately absent — the column defaults to `private`, and
  // `PATCH /templates/publish/:id` is the only thing that should ever write it.
  const created = (await request("/templates", {
    method: "POST",
    body: JSON.stringify({
      title: tokens.title,
      description: tokens.rationale,
      category: tokens.category,
      tags: PROVENANCE_TAGS,
      meta,
    }),
  })) as { doc?: Record<string, unknown> };

  // Payload's REST create wraps the row in `doc`; the custom update endpoint
  // returns it bare.
  const row = (created.doc ?? created) as Record<string, unknown>;
  const id = row.id as number;
  if (typeof id !== "number") {
    throw new Error(`The create call returned no id:\n${JSON.stringify(row)}`);
  }

  const updated = await request(`/templates/update-template/${id}`, {
    method: "PATCH",
    body: JSON.stringify({ data: project }),
  });

  return {
    id,
    slug: String(updated.slug ?? row.slug ?? ""),
    title: String(updated.title ?? row.title ?? tokens.title),
    visibility: String(updated.visibility ?? row.visibility ?? "private"),
  };
};
