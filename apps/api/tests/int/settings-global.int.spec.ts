import { Payload } from 'payload'
import { describe, it, beforeAll, expect, afterAll } from 'vitest'
import { initPayload, uid } from './helpers'

let payload: Payload

describe('Settings Global', () => {
  let original: { publicApiKey?: string; privateApiKey?: string } = {}

  beforeAll(async () => {
    payload = await initPayload()
    // Snapshot so the dev environment's real keys survive this suite.
    original = await payload
      .findGlobal({ slug: 'settings-global' })
      .catch(() => ({}) as never)
  })

  it('updates and reads back both keys', async () => {
    const publicApiKey = `pub-${uid()}`
    const privateApiKey = `priv-${uid()}`

    const updated = await payload.updateGlobal({
      slug: 'settings-global',
      data: { publicApiKey, privateApiKey },
    })
    expect(updated.publicApiKey).toEqual(publicApiKey)

    const read = await payload.findGlobal({ slug: 'settings-global' })
    expect(read.publicApiKey).toEqual(publicApiKey)
    expect(read.privateApiKey).toEqual(privateApiKey)
  })

  it('requires both keys', async () => {
    await expect(
      payload.updateGlobal({
        slug: 'settings-global',
        // @ts-expect-error — `privateApiKey` is required
        data: { publicApiKey: `pub-${uid()}`, privateApiKey: null },
      }),
    ).rejects.toThrow()
  })

  it('is readable without authentication', async () => {
    // `access.read` is `() => true`. Asserted so the exposure is a deliberate,
    // visible decision — note this also exposes `privateApiKey` to anonymous
    // callers of GET /api/globals/settings-global.
    const anonymous = await payload.findGlobal({
      slug: 'settings-global',
      overrideAccess: false,
    })
    expect(anonymous).toBeDefined()
    expect(anonymous.publicApiKey).toBeTruthy()
    expect(anonymous.privateApiKey).toBeTruthy()
  })

  afterAll(async () => {
    if (original?.publicApiKey && original?.privateApiKey) {
      await payload
        .updateGlobal({
          slug: 'settings-global',
          data: {
            publicApiKey: original.publicApiKey,
            privateApiKey: original.privateApiKey,
          },
        })
        .catch(() => undefined)
    }
  })
})
