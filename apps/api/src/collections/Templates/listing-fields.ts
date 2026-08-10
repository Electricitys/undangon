import type { Field } from 'payload'
import { makeListingField } from '@/marketplace/listing-fields'

/**
 * Marketplace terms for a template.
 *
 * The group itself is shared with blocks and block packs — see
 * `@/marketplace/listing-fields` for why every rule, default and field-level
 * access function is identical across kinds. Only the admin copy varies.
 */
export const ListingField: Field = makeListingField({ itemLabel: 'template' })
