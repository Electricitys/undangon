import { GlobalConfig } from 'payload'
import { checkRBAC } from '@/utils/check-rbac'
import { authNormalize } from '@/utils/user-normalize'

const isAdmin = ({ req }: { req: { user?: unknown } }): boolean => {
  const user = authNormalize(req.user as never)?.user
  if (!user) return false
  return checkRBAC((user.roles as string[]) || [], ['system-admin', 'admin'])
}

/**
 * Platform settings. These are service credentials, so the whole global is
 * admin-only.
 *
 * Previously `read` was `() => true`, which meant an anonymous
 * `GET /api/globals/settings-global` returned `privateApiKey` — and because the
 * API is published directly on its own port, the proxy did not shield it.
 * `update` was also undefined, so *any* signed-in user could rewrite the keys.
 */
export const SettingsGlobal: GlobalConfig = {
  slug: 'settings-global',
  // "Global" in the slug is a Payload artefact, not part of the name.
  label: 'Settings',
  admin: {
    group: 'Platform',
  },
  access: {
    read: isAdmin,
    update: isAdmin,
  },
  fields: [
    {
      name: 'publicApiKey',
      type: 'text',
      required: true,
    },
    {
      name: 'privateApiKey',
      type: 'text',
      required: true,
      // Defence in depth: even if `read` above is ever loosened, the secret
      // stays admin-only.
      access: {
        read: isAdmin,
      },
      admin: {
        description: 'Service API key. Never expose this to the browser.',
      },
    },
  ],
}
