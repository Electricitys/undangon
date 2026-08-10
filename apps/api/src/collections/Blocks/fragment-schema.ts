import { JSONField } from 'payload'

/**
 * The current fragment format. Bump when the shape changes in a way a reader has
 * to branch on; `deserialize` in `@repo/editor/blocks` refuses an unknown version
 * rather than guessing.
 */
export const BLOCK_FRAGMENT_VERSION = 1

/**
 * A block's payload: a **fragment of a GrapesJS project**, not a document.
 *
 * ### `components` is an array of definition objects, never an HTML string
 * This is the single most important constraint in the whole feature, and the
 * previous version of this file encoded the opposite (`content: { type: 'string' }`).
 * GrapesJS parses a string `components` lazily through `ParserHtml` → `DOMParser`,
 * which does not exist in Node — so an HTML-string block renders fine in the editor
 * and **500s the published page** the moment somebody actually places it. Nothing
 * parses a type that is never instantiated, which is exactly why the failure hides
 * until a real customer hits it.
 *
 * The invariant is enforced three times over, because one enforcement point that
 * can be bypassed is none: the serializer refuses to emit a string, the zod schema
 * on `PATCH /blocks/update-block/:id` rejects one, and this schema types
 * `components` as an array of objects.
 *
 * ### `styles` are already namespaced
 * GrapesJS style rules are project-level and keyed by selector, and its generated
 * ids (`#i3fk`) are unique only within one project. The serializer rewrites every
 * id-keyed rule into a class-keyed rule under a block-scoped prefix before it gets
 * here, so a fragment can be dropped into any host project, twice, without
 * colliding with the host or with itself.
 *
 * ### What is deliberately absent
 * **Content-field definitions.** A block never contributes to
 * `dataSources[content].schema`. Field `name` identity is immutable in the
 * content-fields contract, so merging a foreign block's fields into a host template
 * has no safe collision resolution — a sold block binds to whatever fields the host
 * already has, or to nothing.
 *
 * `additionalProperties: false` is the same closed-envelope discipline as
 * `Templates/field-data-schema.ts`, and carries the same trap: a key that is not in
 * this schema *and* not in the endpoint's zod schema is silently stripped on save.
 * Add new keys to both, or watch them vanish.
 */
export const BlockFragmentSchema: JSONField['jsonSchema'] = {
  uri: 'a://b/block-fragment.json',
  fileMatch: ['a://b/block-fragment.json'],
  schema: {
    type: 'object',
    properties: {
      version: { type: 'number' },
      components: {
        type: 'array',
        items: { type: 'object' },
        description: 'GrapesJS component definition objects. Never an HTML string.',
      },
      styles: { type: 'array', items: { type: 'object' } },
      fontFamilies: { type: 'array', items: { type: 'object' } },
      assets: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            src: { type: 'string' },
            mediaId: { type: 'number' },
          },
          additionalProperties: true,
        },
      },
    },
    required: ['version', 'components'],
    additionalProperties: false,
  },
}

/** The stored shape, as read back off the column. Every key may be absent. */
export type StoredBlockFragment = {
  version?: number | null
  components?: unknown[] | null
  styles?: unknown[] | null
  fontFamilies?: unknown[] | null
  assets?: { src?: string | null; mediaId?: number | null }[] | null
}

/** An empty but *valid* fragment — the default for a block that has never saved. */
export const EMPTY_BLOCK_FRAGMENT = {
  version: BLOCK_FRAGMENT_VERSION,
  components: [],
  styles: [],
  fontFamilies: [],
  assets: [],
}
