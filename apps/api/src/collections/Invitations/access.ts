import { contentCreate, contentManage, contentRead } from '@/utils/content-access'

// Invitations are private to their team (no public listing).
export const canReadPage = contentRead()
export const canUpdatePage = contentManage
export const canCreatePage = contentCreate
export const canDeletePage = contentManage
