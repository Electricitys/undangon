import { checkRBAC } from '@/utils/check-rbac'
import { parseQueryString } from '@/utils/query-string-parser'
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
  // const searchParams = parseQueryString(props.req.searchParams.toString())
  const collection = routeParams?.collection

  // console.log('USER collection', collection)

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
