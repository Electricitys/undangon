import { Invitation, Media } from '@/payload-types'
import { base64ToFileBuffer, extForMime } from '@/utils/base64-to-file-constructor'
import { generateId } from '@/utils/generate-id'
import { userCanManageContent } from '@/utils/content-access'
import { authNormalize } from '@/utils/user-normalize'
import { GUEST_MESSAGE_CHANNELS } from '@/collections/Guests/messages'
import { NotFound, PayloadHandler } from 'payload'
import z, { ZodError } from 'zod'

const paramsSchema = z.object({
  id: z.string(),
})

const dataSchema = z.object({
  title: z.string().optional(),
  description: z.string().optional(),
  slug: z.string().optional(),
  /** The customer's chosen share image, as an id. `null` clears it. */
  coverAsset: z.union([z.string(), z.number(), z.null()]).optional(),
  /** Base64 canvas snapshot, turned into a `media-thumbnails` row below. */
  thumbnailAsset: z.string().optional(),
  assets: z.array(z.number()).optional(),
  contentValues: z.record(z.string(), z.unknown()).optional(),
  // Zod strips unknown keys, so every key the editor persists must be listed
  // here or it is silently dropped. `state` in particular gates the public
  // endpoint (`isInvitationPublished`) — omitting it made publishing a no-op
  // and left `/i/[slug]` permanently 404. Inner keys are optional so a save
  // from an older project shape cannot 400.
  data: z
    .object({
      title: z.string().optional(),
      state: z.string().optional(),
      dataSources: z.array(z.any()),
      pages: z.array(z.any()),
      fontFamilies: z.array(z.any()).optional(),
      symbols: z.array(z.any()),
      styles: z.array(z.any()),
    })
    .optional(),
  meta: z.object().optional(),
  // Saved WhatsApp message templates. Listed here for the same reason `state` is:
  // this schema *strips* unknown keys, so a field the composer PATCHes but that
  // is missing from this list would be discarded without an error — the exact
  // silent no-op that made publishing stop working once.
  guestMessages: z
    .array(
      z.object({
        id: z.string().optional(),
        name: z.string(),
        channel: z.enum(GUEST_MESSAGE_CHANNELS).optional(),
        body: z.string(),
      }),
    )
    .optional(),
  // The Wishes tab's off switch. Listed here for the same reason `state` and
  // `guestMessages` are: this schema *strips* unknown keys, so a field the panel
  // PATCHes but that is missing from this list is discarded without an error —
  // the switch would flip in the UI and mean nothing.
  wishesClosed: z.boolean().optional(),
  tags: z.array(z.string()).optional(), // Correctly typed for your JSON flat string array schema
})

export const InvitationUpdateByIdHandler: PayloadHandler = async (req) => {
  const { payload, routeParams, json, user } = req

  if (!user) {
    return Response.json(
      { errors: [{ message: 'You are not allowed to perform this action.' }] },
      { status: 403 },
    )
  }

  try {
    const raw = await json?.()
    const params = paramsSchema.parse(routeParams)
    const data = dataSchema.parse(raw)

    const invitation = await payload.findByID({
      collection: 'invitations',
      id: params.id,
    })

    const currentUser = authNormalize(user)?.user
    const allowed =
      currentUser &&
      (await userCanManageContent(payload, invitation, currentUser, req))
    if (!allowed)
      return Response.json(
        { errors: [{ message: 'You are not allowed to perform this action.' }] },
        { status: 403 },
      )

    let thumbnailAsset = invitation.thumbnailAsset as Media | undefined

    if (typeof data.thumbnailAsset !== 'undefined' && data.thumbnailAsset) {
      // Decode first: the extension follows the client's data-URL mime rather
      // than being hardcoded, so switching the editor's canvas format does not
      // leave a `.jpeg` name on WebP bytes.
      const fileAsset = base64ToFileBuffer(data.thumbnailAsset)
      const fileName = `invitation_${data.slug || invitation.slug}_thumbnail_${generateId()}.${extForMime(fileAsset.mimetype)}`
      const tags = ['invitation', 'invitation-invitation', `invitation-${invitation?.id}`]
      const file = {
        data: fileAsset.buffer,
        mimetype: fileAsset.mimetype,
        name: thumbnailAsset?.filename || fileName,
        size: fileAsset.size,
      }
      if (thumbnailAsset) {
        thumbnailAsset = await payload.update({
          collection: 'media-thumbnails',
          id: thumbnailAsset.id,
          file: file,
          data: {
            tags: tags,
          },
        })
      } else {
        thumbnailAsset = await payload.create({
          collection: 'media-thumbnails',
          file: file,
          data: {
            alt: fileName,
            filename: fileName,
            tags: tags,
            focalX: 50,
            focalY: 0,
          },
        })
      }
    }

    // 1. Combine and map all top-level payload values to avoid wiping unpassed items
    const updateData: Partial<Invitation> = {
      ...(data.title !== undefined && { title: data.title }),
      ...(data.description !== undefined && { description: data.description }),
      ...(data.slug !== undefined && { slug: data.slug }),
      // `null` is a meaningful value here, not an omission — it clears the
      // chosen cover and drops the invitation back to its canvas snapshot. So
      // this tests `!== undefined` and must not be shortened to a truthy check.
      ...(data.coverAsset !== undefined && {
        coverAsset: data.coverAsset === null ? null : Number(data.coverAsset),
      }),
      ...(data.assets !== undefined && { assets: data.assets as any }),
      ...(data.contentValues !== undefined && { contentValues: data.contentValues }),
      ...(data.data !== undefined && { data: data.data }),
      ...(data.meta !== undefined && { meta: data.meta }),
      ...(data.guestMessages !== undefined && {
        guestMessages: data.guestMessages as Invitation['guestMessages'],
      }),
      ...(data.wishesClosed !== undefined && { wishesClosed: data.wishesClosed }),
      ...(data.tags !== undefined && { tags: data.tags }), // Clean array of strings saved right to your JSON type field
      ...(thumbnailAsset && { thumbnailAsset: thumbnailAsset.id }),
    }

    // 2. Perform the update with the fully mapped data payload
    const updatedInvitation = await payload.update({
      collection: 'invitations',
      id: invitation.id,
      data: updateData,
    })

    return Response.json(updatedInvitation as Invitation, {
      status: 200,
    })
  } catch (err) {
    console.error(err)
    if (err instanceof ZodError) {
      return Response.json(
        {
          message: `Bad request: Validation Error`,
          errors: err.issues,
        },
        { status: 400 }, // Changed schema parameters failures from 500 to 400 Bad Request
      )
    } else if (err instanceof NotFound) {
      return Response.json(
        {
          message: err.message,
          errors: [
            {
              name: err.name,
              message: err.message,
              status: err.status,
              data: err.data,
            },
          ],
        },
        { status: 404 }, // Changed not found records from 500 to 404 Not Found
      )
    }
    return Response.json(
      {
        message: 'Something went wrong',
        errors: [
          { message: err instanceof Error ? err.message : 'Unknown database execution error' },
        ],
      },
      { status: 500 },
    )
  }
}
