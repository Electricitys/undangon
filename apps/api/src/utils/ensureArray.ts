export function ensureArray<T>(value: T | T[] | null | undefined): T[] {
  if (Array.isArray(value)) {
    return value // Already an array, return as is
  } else if (value === undefined || value === null) {
    return [] // If null or undefined, return an empty array
  } else {
    return [value] // Otherwise, wrap the value in a new array
  }
}
