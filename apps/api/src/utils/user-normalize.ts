import type { Config, Key, User } from '@/payload-types'

export const authNormalize = (
  credential: Config['user'] | null,
): {
  user: User
  key: Key | null
} | null => {
  // 1. Guard against null or undefined credentials passed at runtime
  if (!credential) return null

  // 2. Runtime Type Guard: If 'owner' exists, it's an API Key document
  if (typeof credential === 'object' && 'owner' in credential && credential.owner) {
    return {
      // If owner is populated as an object, cast or use it directly
      user: credential.owner as User,
      key: credential as Key,
    }
  }

  // 3. Fallback: It is a standard User document
  return {
    user: credential as User,
    key: null,
  }
}
