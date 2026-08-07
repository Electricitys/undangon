import type { Payload } from 'payload'
import { isDev, isTest } from '@/utils/helper'
import { ensureSeedUser, type SeedUserInput } from './ensure-user'

type SeedUser = SeedUserInput & {
  /** True when the password came from a default rather than the environment. */
  usesDefaultPassword: boolean
}

const fromEnv = (
  key: string,
  fallback: string,
): { value: string; fromEnv: boolean } => {
  const value = process.env[key]
  return value ? { value, fromEnv: true } : { value: fallback, fromEnv: false }
}

/**
 * The two platform accounts.
 *
 * `admin` runs the product (curates the asset library, manages users);
 * `sys-admin` is the platform-operator role, deliberately excluded from
 * `DESIGNER_ROLES` on the web side so it never picks up authoring surfaces.
 *
 * Credentials come from the environment when set, so a real deployment is not
 * stuck with a published default. See the production guard in `seedFirstUser`.
 */
const platformUsers = (): SeedUser[] => {
  const adminPassword = fromEnv('SEED_ADMIN_PASSWORD', 'changeme')
  const sysAdminPassword = fromEnv('SEED_SYSADMIN_PASSWORD', 'changeme')

  return [
    {
      username: fromEnv('SEED_ADMIN_USERNAME', 'admin').value,
      email: fromEnv('SEED_ADMIN_EMAIL', 'admin@undangon.com').value,
      password: adminPassword.value,
      usesDefaultPassword: !adminPassword.fromEnv,
      roles: ['admin'],
      name: 'Admin User',
    },
    {
      // `sys-admin`, not `sysadmin`: this matches the account convention
      // already in use, so the seed adopts an existing operator account instead
      // of standing up a second superuser beside it.
      username: fromEnv('SEED_SYSADMIN_USERNAME', 'sys-admin').value,
      email: fromEnv('SEED_SYSADMIN_EMAIL', 'sys-admin@undangon.com').value,
      password: sysAdminPassword.value,
      usesDefaultPassword: !sysAdminPassword.fromEnv,
      roles: ['system-admin'],
      name: 'System Administrator',
    },
  ]
}

/**
 * Ensures the platform accounts exist, find-or-create by username.
 *
 * This used to run only when the users table was completely empty, which meant
 * any account added to the seed later never appeared on an existing database —
 * you had to wipe it or insert by hand. Matching per-user (the same shape
 * `seedUserTest` uses) makes adding a role a code change rather than a migration
 * chore.
 *
 * Nothing is ever *updated*: an existing account keeps whatever password and
 * roles it has, so this cannot silently re-grant privileges or reset a password
 * an operator deliberately changed.
 */
export const seedFirstUser = async (payload: Payload) => {
  for (const { usesDefaultPassword, ...seedUser } of platformUsers()) {
    // Never conjure a known-password superuser in production. Set the
    // SEED_*_PASSWORD env vars if you genuinely want these provisioned there.
    if (usesDefaultPassword && !isDev && !isTest) {
      const envKey = seedUser.roles?.includes('system-admin') ? 'SYSADMIN' : 'ADMIN'
      payload.logger.warn(
        `Skipping seed of \`${seedUser.username}\`: refusing to create a default-password ` +
          `account outside development. Set SEED_${envKey}_PASSWORD to provision it.`,
      )
      continue
    }

    await ensureSeedUser(payload, seedUser)
  }

  // NOTE: this used to also create a `public` user with `roles: ['admin']` plus
  // a "Public Access" API key, which the web app used to render public pages.
  // Public pages now authenticate with nothing — they read published content
  // through the `/{invitations,templates}/public/:slug` endpoints — so that
  // admin-privileged key no longer exists. If you need a service credential
  // for a script, create a dedicated least-privilege user for it.
}
