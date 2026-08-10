import { contentCreate, contentManage, contentRead } from '@/utils/content-access'

/**
 * Blocks are ordinary team content, and are read/written on exactly the same
 * terms as templates and invitations.
 *
 * The interesting gate is not here — it is the field-level one on `content`
 * (`content-access.ts`). Collection access answers "may you see that this block
 * exists"; the field gate answers "may you have the thing you would be buying".
 * Keeping them separate is what lets the editor's library panel show every listed
 * block, with its cover and its price, while withholding the design itself.
 *
 * Note `allowPublic: true`: any signed-in user may read a `visibility: 'public'`
 * block row. That is the shop window, and it is safe precisely because `content`
 * is gated one level down.
 */
export const canReadBlock = contentRead({ allowPublic: true })
export const canUpdateBlock = contentManage
export const canCreateBlock = contentCreate
export const canDeleteBlock = contentManage
