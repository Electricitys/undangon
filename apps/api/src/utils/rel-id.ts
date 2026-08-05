/**
 * Normalizes a Payload relationship value to its numeric id.
 *
 * Relationship fields come back either as a raw id or as a populated document
 * depending on `depth`, so comparing them directly is a common source of bugs.
 */
export const relId = (value: unknown): number | undefined => {
  if (value == null) return undefined
  if (typeof value === 'object') return (value as { id?: number }).id
  return value as number
}
