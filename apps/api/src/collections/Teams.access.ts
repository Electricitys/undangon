import { Template, User } from '@/payload-types'
import { checkRBAC } from '@/utils/check-rbac'
import { authNormalize } from '@/utils/user-normalize'
import { Access } from 'payload'

export const canReadPage: Access<Template> = (props) => {
  const user = authNormalize(props.req.user)?.user

  if (!user) return false

  if (checkRBAC(user.roles || [], ['system-admin', 'admin'])) {
    return true
  }

  if (checkRBAC(user.roles || [], ['user', 'designer'])) {
    return { or: [{ 'members.member': { in: [user.id] } }] }
  }
  return false
}
