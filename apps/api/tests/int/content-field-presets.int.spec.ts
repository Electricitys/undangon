import { Payload } from 'payload'
import { describe, it, beforeAll, afterAll, expect } from 'vitest'
import { TEMPLATE_CATEGORIES } from '@/collections/Templates/categories'
import { SEED_BLOCKS } from '@/seeds/blocks'
import { presetFieldsFrom } from '@repo/editor/content-fields/presets'
import { CONTENT_DS_ID, readContentFields } from '@repo/editor/content-fields'
import type { ContentFieldPreset, Template, User } from '@/payload-types'
import { createTestUser, deleteDocs, deleteUsers, initPayload, uid } from './helpers'

let payload: Payload

const presetFor = async (category: string) => {
  const found = await payload.find({
    collection: 'content-field-presets',
    where: { category: { equals: category } },
    depth: 0,
    overrideAccess: true,
  })
  return found.docs[0] as ContentFieldPreset | undefined
}

/**
 * The starter vocabulary, and the thing that makes it non-cosmetic: a binding to
 * an undeclared content field resolves to **empty with no error anywhere**, so a
 * preset that stops covering what the seeded blocks bind to publishes blank
 * sections and says nothing about it.
 */
describe('Content field presets', () => {
  beforeAll(async () => {
    payload = await initPayload()
  })

  it.each([...TEMPLATE_CATEGORIES])('seeds a preset for %s', async (category) => {
    const preset = await presetFor(category)
    expect(preset).toBeDefined()
    expect(preset?.isActive).toBe(true)
    expect(preset?.fields?.length).toBeGreaterThan(0)
  })

  it('declares every name the starter blocks bind to', async () => {
    // The regression this exists for: rename or drop `brideName` here and the
    // seeded cover block still *renders*, just with nothing in it.
    const bound = new Set<string>()
    for (const match of JSON.stringify(SEED_BLOCKS).matchAll(
      /content\.values\.([A-Za-z_][A-Za-z0-9_]*)/g,
    )) {
      bound.add(match[1]!)
    }
    expect(bound.size).toBeGreaterThan(0)

    const wedding = presetFieldsFrom(await presetFor('wedding'))
    const declared = new Set(wedding.map((field) => field.name))
    expect([...bound].filter((name) => !declared.has(name))).toEqual([])
  })

  it('never ships a repeater with fewer than two sample rows', async () => {
    // Zero bakes `#<id>{display:none}` into the saved stylesheet; exactly one
    // hits `rebuildChildrenFromCollection`'s early return, which publishes a
    // customer's first row invisible.
    for (const category of TEMPLATE_CATEGORIES) {
      for (const field of presetFieldsFrom(await presetFor(category))) {
        if (field.control !== 'repeater') continue
        expect(
          Array.isArray(field.default) ? field.default.length : 0,
          `${category}.${field.name}`,
        ).toBeGreaterThanOrEqual(2)
      }
    }
  })

  it('is idempotent, and never overwrites an admin’s edit', async () => {
    const before = await presetFor('wedding')
    await payload.update({
      collection: 'content-field-presets',
      id: before!.id,
      data: { label: 'Wedding (edited)' },
      overrideAccess: true,
    })

    const { seedContentFieldPresets } = await import('@/seeds/content-field-presets')
    await seedContentFieldPresets(payload)

    const after = await presetFor('wedding')
    expect(after?.id).toBe(before!.id)
    expect(after?.label).toBe('Wedding (edited)')

    await payload.update({
      collection: 'content-field-presets',
      id: before!.id,
      data: { label: before!.label },
      overrideAccess: true,
    })
  })
})

describe('Template creation seeds its category’s content fields', () => {
  let owner: User
  const createdTemplates: number[] = []

  const createTemplate = async (data: Record<string, unknown>) => {
    const template = (await payload.create({
      collection: 'templates',
      data: { title: `preset-${uid()}`, owner: owner.id, ...data },
      overrideAccess: true,
    })) as Template
    createdTemplates.push(template.id)
    return template
  }

  beforeAll(async () => {
    payload = await initPayload()
    owner = await createTestUser(payload, { roles: ['designer'], prefix: 'preset' })
  })

  afterAll(async () => {
    await deleteDocs(payload, 'templates', createdTemplates)
    await deleteUsers(payload, [owner?.id])
  })

  it('declares the wedding fields, with their sample values seeded', async () => {
    const template = await createTemplate({ category: 'wedding' })
    const fields = readContentFields(template.data)

    expect(fields.map((field) => field.name)).toContain('brideName')
    expect(fields.map((field) => field.name)).toContain('groomName')

    // The record, not just the schema — it is what renders before anyone has
    // filled anything in.
    const source = (template.data as { dataSources: { id: string; records: unknown[] }[] })
      .dataSources.find((ds) => ds.id === CONTENT_DS_ID)
    expect(source?.records?.[0]).toMatchObject({ brideName: 'Ayu' })
  })

  it('gives a different category a different vocabulary', async () => {
    const template = await createTemplate({ category: 'corporate' })
    const names = readContentFields(template.data).map((field) => field.name)

    expect(names).toContain('organizerName')
    expect(names).not.toContain('brideName')
  })

  it('leaves `pages` empty, so the editor falls back to its starter page', async () => {
    // `TemplateDataSchema` requires the key; an empty array is how the editor is
    // told there is nothing here yet. A starter page invented server-side would
    // be a second copy of the editor's own default.
    const template = await createTemplate({ category: 'wedding' })
    expect((template.data as { pages: unknown[] }).pages).toEqual([])
  })

  it('never clobbers a project supplied at create time', async () => {
    // The AI generator creates templates with a full project already assembled.
    const supplied = {
      title: 'Generated',
      state: 'draft',
      pages: [{ name: 'Home page' }],
      dataSources: [],
    }
    const template = await createTemplate({ category: 'wedding', data: supplied })

    expect(template.data).toMatchObject(supplied)
    expect(readContentFields(template.data)).toEqual([])
  })

  it('does not touch `data` on update', async () => {
    const template = await createTemplate({ category: 'wedding' })
    const updated = (await payload.update({
      collection: 'templates',
      id: template.id,
      data: { title: 'Renamed' },
      overrideAccess: true,
    })) as Template

    expect(readContentFields(updated.data).length).toBe(
      readContentFields(template.data).length,
    )
  })
})
