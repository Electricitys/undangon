import type { CollectionConfig } from 'payload'
import {
  CONTENT_FIELD_CONTROLS,
  SCALAR_CONTENT_FIELD_CONTROLS,
  isValidContentFieldName,
} from '@repo/editor/content-fields'
import { TEMPLATE_CATEGORIES } from '@/collections/Templates/categories'
import {
  canManageContentFieldPreset,
  canReadContentFieldPreset,
} from './access'

/**
 * The default content fields a new template of a given category starts with.
 *
 * Seeded once from `seeds/content-field-presets.ts` and **never re-applied**, so
 * an admin's edits here survive every restart — the same contract `ensureSeedPlan`
 * states for the price list. This collection is the source of truth; the hardcoded
 * catalog is only how it gets its first row.
 *
 * Read by two things: the Templates `beforeChange` hook, which seeds a new
 * template's project from the row for its category, and the editor's Content
 * Fields panel, which offers "Add preset fields". Neither ever writes back.
 *
 * The rows are modelled as **real fields rather than one JSON blob**. A field
 * `name` that is not a valid identifier binds to nothing and renders empty with no
 * error anywhere, which is precisely the failure this feature exists to prevent —
 * so it is worth having Payload validate it in the admin form rather than
 * discovering it on a designer's canvas.
 */

/** Reuses the editor's single control registry, so the two can never drift. */
const controlOptions = CONTENT_FIELD_CONTROLS.map((control) => ({
  label: control.label,
  value: control.value,
}))

const scalarControlOptions = SCALAR_CONTENT_FIELD_CONTROLS.map((control) => ({
  label: control.label,
  value: control.value,
}))

/** One home for the identifier rule — the editor's own predicate. */
const validateFieldName = (value: unknown): string | true => {
  if (typeof value !== 'string' || !value.trim()) return 'A field name is required.'
  return isValidContentFieldName(value.trim())
    ? true
    : "Use letters, numbers and underscores, starting with a letter. Not 'id'."
}

export const ContentFieldPresets: CollectionConfig = {
  slug: 'content-field-presets',
  admin: {
    group: 'Content',
    useAsTitle: 'label',
    defaultColumns: ['label', 'category', 'isActive', 'updatedAt'],
    description:
      'The default content fields a new template starts with, per category. Edits here apply to templates created from now on — an existing template holds its own copy.',
  },
  // No drafts, for the reason Plans documents: Payload defaults a new
  // draft-enabled document to `_status: 'draft'`, so a seeded row would be
  // invisible to the very lookup that resolves it. `isActive` is the publish axis.
  access: {
    read: canReadContentFieldPreset,
    create: canManageContentFieldPreset,
    update: canManageContentFieldPreset,
    delete: canManageContentFieldPreset,
  },
  fields: [
    {
      // Stable identifier, and the only key the seed and the create hook look up.
      // Do not rename casually.
      name: 'category',
      type: 'select',
      options: [...TEMPLATE_CATEGORIES],
      required: true,
      unique: true,
      index: true,
    },
    {
      name: 'label',
      type: 'text',
      required: true,
      admin: { description: 'Shown in the editor’s "Add preset fields" menu.' },
    },
    {
      name: 'description',
      type: 'text',
    },
    {
      name: 'isActive',
      type: 'checkbox',
      defaultValue: true,
      admin: {
        description:
          'Inactive presets are not offered in the editor and are not applied to new templates.',
      },
    },
    {
      name: 'fields',
      type: 'array',
      labels: { singular: 'Field', plural: 'Fields' },
      admin: {
        description:
          'Row order is the order the customer’s form renders in.',
        initCollapsed: true,
      },
      fields: [
        {
          name: 'name',
          type: 'text',
          required: true,
          validate: validateFieldName,
          admin: {
            description: 'Bound as content.values.<name>. Letters, numbers, underscores.',
          },
        },
        {
          name: 'label',
          type: 'text',
          required: true,
          admin: { description: 'What the customer sees above the input.' },
        },
        {
          name: 'control',
          type: 'select',
          options: controlOptions,
          defaultValue: 'text',
          required: true,
        },
        {
          name: 'group',
          type: 'text',
          admin: { description: 'Optional section heading, e.g. "Couple".' },
        },
        {
          name: 'required',
          type: 'checkbox',
          defaultValue: false,
        },
        {
          name: 'placeholder',
          type: 'text',
        },
        {
          name: 'helpText',
          type: 'text',
        },
        {
          // Held as text and coerced to the control's real type on read
          // (`coerceContentDefault`), exactly as the designer-facing dialog does
          // with its own single text input.
          name: 'defaultValue',
          type: 'text',
          admin: {
            condition: (_, siblingData) => siblingData?.control !== 'repeater',
            description:
              'Sample content. Shown on the canvas while designing, and what a customer’s invitation starts with.',
          },
        },
        {
          name: 'options',
          type: 'array',
          labels: { singular: 'Choice', plural: 'Choices' },
          admin: { condition: (_, siblingData) => siblingData?.control === 'select' },
          fields: [{ name: 'value', type: 'text', required: true }],
        },
        {
          name: 'columns',
          type: 'array',
          labels: { singular: 'Column', plural: 'Column' },
          admin: {
            condition: (_, siblingData) => siblingData?.control === 'repeater',
            description: 'One row of the list. Bound per row as {collectionId, path: <name>}.',
          },
          fields: [
            {
              name: 'name',
              type: 'text',
              required: true,
              validate: validateFieldName,
            },
            { name: 'label', type: 'text', required: true },
            {
              // Scalars only: repeaters nest exactly one level (ADR 0009).
              name: 'control',
              type: 'select',
              options: scalarControlOptions,
              defaultValue: 'text',
              required: true,
            },
            { name: 'required', type: 'checkbox', defaultValue: false },
          ],
        },
        {
          name: 'itemLabel',
          type: 'text',
          admin: {
            condition: (_, siblingData) => siblingData?.control === 'repeater',
            description: 'Singular noun for the add button and row headings, e.g. "Photo".',
          },
        },
        {
          name: 'minItems',
          type: 'number',
          min: 0,
          admin: { condition: (_, siblingData) => siblingData?.control === 'repeater' },
        },
        {
          name: 'maxItems',
          type: 'number',
          min: 0,
          admin: { condition: (_, siblingData) => siblingData?.control === 'repeater' },
        },
        {
          /**
           * The one deliberate JSON escape hatch. A repeater's sample is N rows
           * whose columns are defined by the *sibling* `columns` array, which
           * Payload's schema cannot express as structured fields.
           *
           * Keep **two or more rows**. Zero bakes `#<id>{display:none}` into the
           * saved stylesheet for the template item, and exactly one hits GrapesJS'
           * `rebuildChildrenFromCollection` early return — the bug that publishes a
           * customer's first row invisible. See `AGENDA_FIELD` for the long version.
           */
          name: 'defaultRows',
          type: 'json',
          admin: {
            condition: (_, siblingData) => siblingData?.control === 'repeater',
            description:
              'Sample rows, e.g. [{"photo":"","caption":"Foto 1"}, …]. Use two or more.',
          },
        },
      ],
    },
  ],
}
