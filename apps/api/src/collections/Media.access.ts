import { checkRBAC } from '@/utils/check-rbac'
import { Access } from 'payload'

export const canReadPage: Access = (props) => {
  const user = props.req.user
  const filename = props.data?.filename
  if (filename) return true
  if (!user) return false
  if (checkRBAC(user.roles || [], ['system-admin'])) {
    return true
  }

  if (checkRBAC(user.roles || [], ['admin'])) {
    // Read
    return { or: [{ 'owner.roles': { not_in: ['system-admin'] } }] }
  }

  if (checkRBAC(user.roles || [], ['user', 'designer'])) {
    // Read
    return {
      or: [
        { 'owner.roles': { not_in: ['system-admin'] } },
        { 'owner.roles': { not_in: ['admin'] } },
      ],
    }
  }

  return false
}
