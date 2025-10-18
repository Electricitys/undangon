import { checkRBAC } from '@/utils/check-rbac'
import { Access, Where } from 'payload'

export const canReadPage: Access = (props) => {
  const user = props.req.user
  const id = props.id
  const data = props.data
  if (!user) return false
  if (user.id === id) return true
  if (checkRBAC(user.roles || [], ['system-admin'])) {
    return true
  }

  const routeParams = props.req.routeParams
  const collection = routeParams?.collection

  if (collection) {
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
      or: [
        {
          roles: { not_in: ['system-admin', 'admin'] },
        },
      ],
    }
  }

  return response
}
