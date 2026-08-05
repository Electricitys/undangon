import { contentCreate, contentManage, contentRead } from '@/utils/content-access'

// Templates are readable by members of their team, and by anyone when public.
export const canReadPage = contentRead({ allowPublic: true })
// Create / update / delete are limited to members of the content's team.
export const canUpdatePage = contentManage
export const canCreatePage = contentCreate
export const canDeletePage = contentManage
