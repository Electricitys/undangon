import { checkRBAC } from '@/utils/check-rbac'
import { Access } from 'payload'

export const canReadPage: Access = (props) => {
  const user = props.req.user
  const id = props.id
  const data = props.data
  if (!user) return false
  console.log('read page', id, user, data)
  if (checkRBAC(user.roles || [], ['system-admin'])) {
    return true
  }
  if (checkRBAC(user.roles || [], ['admin', 'user', 'designer'])) {
    return {
      or: [
        {
          roles: { not_in: ['system-admin'] },
        },
      ],
    }
  }

  // if (checkRBAC(user.roles || [], ['user', 'designer'])) {
  //   return { or: [{ id: { equals: user.id } }] }
  // }
  return false
}
