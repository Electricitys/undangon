import type { CollectionConfig } from 'payload'
import {
  canCreatePage,
  canDeleteUser,
  canReadPage,
  canUpdateUser,
  canWriteRoles,
} from './Users.access'
import { ensurePersonalTeam, personalTeamKey } from '@/utils/ensure-personal-team'

export const Users: CollectionConfig = {
  slug: 'users',
  admin: {
    useAsTitle: 'email',
    defaultColumns: ['email', 'username', 'avatarAsset', 'roles'],
  },
  hooks: {
    // Give every new user a personal team (their private space).
    afterChange: [
      async ({ doc, operation, req }) => {
        if (operation === 'create' && doc?.id) {
          try {
            await ensurePersonalTeam(req.payload, doc.id, req)
          } catch (err) {
            req.payload.logger.error(
              `Users.afterChange: could not provision personal team for user ${doc.id}: ${
                err instanceof Error ? err.message : String(err)
              }`,
            )
          }
        }
        return doc
      },
    ],
    // Tear the personal team down with its owner. The `owner` FK is ON DELETE
    // SET NULL, so without this the team is stranded — and, because it keeps
    // holding `personal:<id>`, it would block that id from ever being reused.
    // Matching on personalKey works precisely because it survives the FK nulling.
    afterDelete: [
      async ({ id, req }) => {
        try {
          await req.payload.delete({
            collection: 'teams',
            where: { personalKey: { equals: personalTeamKey(Number(id)) } },
            overrideAccess: true,
            context: { allowPersonalTeamDelete: true },
            req,
          })
        } catch (err) {
          req.payload.logger.error(
            `Users.afterDelete: could not remove personal team for user ${id}: ${
              err instanceof Error ? err.message : String(err)
            }`,
          )
        }
      },
    ],
  },
  auth: {
    useAPIKey: true,
    // Explicit session length. The web app refreshes the token proactively
    // before this elapses (see apps/web session-keeper), so an *active* session
    // stays alive; an idle session past this window requires re-login.
    tokenExpiration: 60 * 60 * 2, // 2 hours (seconds)
    cookies: {
      // The browser only ever talks to the web origin (/api is proxied to this
      // backend), so the auth cookie is first-party → "Lax" is correct.
      // If you split web/api onto different sites, switch to sameSite: "None".
      sameSite: 'Lax',
      secure: process.env.NODE_ENV === 'production', // HTTPS-only in prod
      // domain: process.env.COOKIE_DOMAIN, // set if serving across subdomains
    },
    loginWithUsername: {
      allowEmailLogin: true,
      requireEmail: true,
    },
  },
  access: {
    read: canReadPage,
    create: canCreatePage,
    // Both were missing, and Payload's default for an unspecified rule is
    // "any authenticated user" — see the note on `canUpdateUser`.
    update: canUpdateUser,
    delete: canDeleteUser,
  },
  fields: [
    // Email added by default
    {
      saveToJWT: true,
      name: 'username',
      type: 'text',
      unique: true,
      required: true,
      minLength: 3,
    },
    {
      saveToJWT: true,
      name: 'name',
      type: 'text',
    },
    {
      name: 'avatarAsset',
      label: 'Avatar Asset',
      type: 'upload',
      relationTo: 'media',
    },
    {
      name: 'meta',
      type: 'json',
    },
    {
      name: 'isDeleted',
      type: 'checkbox',
    },
    {
      saveToJWT: true,
      name: 'roles',
      type: 'select',
      options: [
        { label: 'SysAdmin', value: 'system-admin' },
        { label: 'Admin', value: 'admin' },
        { label: 'User', value: 'user' },
        { label: 'Designer', value: 'designer' },
      ],
      hasMany: true,
      defaultValue: ['user'],
      // Operators only. `canUpdateUser` deliberately lets someone edit their own
      // record — that is what `/account` is — so without this a customer could
      // PATCH themselves to `['admin']`, which is exactly what they could do
      // before this pair of rules existed.
      access: { create: canWriteRoles, update: canWriteRoles },
    },
    {
      name: 'deletedAt',
      type: 'date',
    },
    {
      name: 'apiKeys',
      type: 'join',
      collection: 'keys',
      on: 'owner',
    },
  ],
}
