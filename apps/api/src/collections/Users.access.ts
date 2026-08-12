import { User } from '@/payload-types'
import { checkRBAC } from '@/utils/check-rbac'
import { authNormalize } from '@/utils/user-normalize'
import { Access, FieldAccess, Where } from 'payload'

/**
 * Who an operator may act on: everyone below them, nobody at their own level.
 *
 * `system-admin` sees everything. `admin` manages customers and designers but
 * not other admins — so one admin cannot lock another out, and neither can reach
 * the platform operator account.
 */
const manageableBy = (roles?: (string | null)[] | null): true | Where | false => {
  if (checkRBAC((roles as string[]) || [], ['system-admin'])) return true
  if (checkRBAC((roles as string[]) || [], ['admin'])) {
    return { roles: { not_in: ['system-admin', 'admin'] } }
  }
  return false
}

export const canReadPage: Access = (props) => {
  const user = authNormalize(props.req.user)?.user
  const id = props.id
  if (!user) return false
  if (user.id === id) return true
  if (checkRBAC(user.roles || [], ['system-admin'])) {
    return true
  }

  let response: Where = {
    or: [
      {
        roles: { not_in: ['system-admin'] },
      },
    ],
  }

  if (checkRBAC(user.roles || [], ['user', 'designer'])) {
    response = {
      or: [{ roles: { not_in: ['system-admin', 'admin'] } }],
    }
  }

  return response
}

/**
 * Editing a user: yourself, or someone an operator outranks.
 *
 * **This was absent**, and Payload's default for an unspecified rule is
 * `Boolean(user)` — so every authenticated account could write every other one.
 * That was not theoretical: a plain customer could PATCH their own `roles` to
 * `['admin']`, and could set the platform admin's password and log in as them.
 *
 * Self-editing is what `/account` is, so it stays — the field-level lock on
 * `roles` is what stops it being an escalation. The two rules are a pair: neither
 * is sufficient alone.
 */
export const canUpdateUser: Access = (props) => {
  const user = authNormalize(props.req.user)?.user
  if (!user) return false
  if (props.id != null && user.id === props.id) return true
  return manageableBy(user.roles)
}

/**
 * Deleting a user: operators only, and never sideways or upwards.
 *
 * Self-deletion is deliberately not included. It is a real feature — erasure is
 * promised in the privacy documents — but it means tearing down a personal team,
 * its content and any live subscription, and quietly granting it through an
 * access rule is not the same thing as building it.
 */
export const canDeleteUser: Access = (props) => {
  const user = authNormalize(props.req.user)?.user
  if (!user) return false
  return manageableBy(user.roles)
}

/**
 * Only an operator may set roles — including on themselves.
 *
 * The load-bearing half of the pair above. `canUpdateUser` lets someone edit
 * their own record, which is exactly the door a self-service escalation walks
 * through, and a collection-level rule cannot see *which field* is being written.
 *
 * Applied to `create` as well, so a public registration cannot name its own
 * roles: the field is stripped from the incoming data and `defaultValue: ['user']`
 * applies, which is what registration wanted anyway.
 */
export const canWriteRoles: FieldAccess = ({ req }) =>
  checkRBAC((authNormalize(req.user)?.user?.roles as string[]) || [], [
    'system-admin',
    'admin',
  ])

export const canCreatePage: Access = (props) => {
  const user = authNormalize(props.req.user)?.user

  const id = props.id
  if (!user) {
    const new_user = props.data as User | undefined
    if (!new_user) {
      return false
    }
    if (!checkRBAC(new_user.roles || [], ['system-admin', 'admin'])) {
      return true
    }
    return false
  }

  if (user.id === id) return true
  if (checkRBAC(user.roles || [], ['system-admin'])) {
    return true
  }

  let response: Where = {
    or: [
      {
        roles: { not_in: ['system-admin'] },
      },
    ],
  }

  if (checkRBAC(user.roles || [], ['user', 'designer'])) {
    response = {
      or: [{ roles: { not_in: ['system-admin', 'admin'] } }],
    }
  }

  return response
}
