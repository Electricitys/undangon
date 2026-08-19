import type { CollectionBeforeChangeHook } from 'payload'
import { contentDataSource } from '@repo/editor/content-fields'
import { presetFieldsFrom } from '@repo/editor/content-fields/presets'
import type { ContentFieldPreset } from '@/payload-types'

/**
 * Gives a brand-new template the default content fields for its category.
 *
 * A designer picks the category on the create form and, until now, landed in an
 * editor that knew nothing about it: an empty Content Fields panel, and a starter
 * block library whose fragments bind to `content.values.brideName` and friends —
 * names the project had not declared, which resolve to **empty with no error
 * anywhere**. Seeding the reserved `content` source here is what closes that: the
 * fields exist, the sample values render, and a dropped starter block reads
 * "Ayu"/"Bagas" instead of nothing.
 *
 * Three guards, each load-bearing:
 *
 * - **Create only.** An update carries the designer's own project; rewriting
 *   `data` on save would destroy the template.
 * - **Only when `data` is empty.** The AI generator creates templates with a full
 *   project already assembled (`spec/assemble.ts`), and this must never clobber it.
 * - **Only from an active preset row.** The `content-field-presets` collection is
 *   the source of truth and an admin may deactivate or empty a category; no row
 *   means no opinion, not a hardcoded fallback.
 *
 * `pages: []` rather than a starter page: inventing one here would be a second copy
 * of the editor's own default. The editor treats an empty `pages` as absent
 * (`templateData?.pages?.length`), which is exactly the intent.
 */
export const seedTemplateContentFields: CollectionBeforeChangeHook = async ({
  data,
  operation,
  req,
}) => {
  if (operation !== 'create') return data

  const existing = data.data
  if (existing && typeof existing === 'object' && Object.keys(existing).length > 0) {
    return data
  }

  const preset = await req.payload.find({
    collection: 'content-field-presets',
    where: {
      and: [
        // `defaultValue: 'other'` is applied before collection hooks run, but a
        // direct Local API create can still omit it.
        { category: { equals: data.category ?? 'other' } },
        { isActive: { equals: true } },
      ],
    },
    limit: 1,
    depth: 0,
    overrideAccess: true,
    req,
  })

  const fields = presetFieldsFrom(preset.docs[0] as ContentFieldPreset | undefined)
  if (!fields.length) return data

  return {
    ...data,
    data: { dataSources: [contentDataSource(fields)], pages: [] },
  }
}
