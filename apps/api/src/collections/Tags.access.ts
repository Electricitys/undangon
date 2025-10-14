import { Template } from '@/payload-types'
import { checkRBAC } from '@/utils/check-rbac'
import { Access, PayloadRequest } from 'payload'

type AccessAdminPage = ({ req }: { req: PayloadRequest }) => boolean | Promise<boolean>

export const canAccessAdminPage: AccessAdminPage = ({ req }) => {
  const user = req.user
  if (!user) return false

  if (checkRBAC(user.roles || [], ['admin'])) {
    return true
  }
  return true
}

export const canReadPage: Access<Template> = (props) => {
  const user = props.req.user
  if (!user) return false

  if (checkRBAC(user.roles || [], ['admin'])) {
    return true
  }

  // if (checkRBAC(user.roles || [], ['user', 'designer'])) {
  //   return { or: [{ owner: { equals: user.id } }] }
  // }
  return false
}
