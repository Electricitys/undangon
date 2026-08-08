/**
 * Display label for a Payload relationship value.
 *
 * Relationships come back either as a raw id or as a populated document
 * depending on the query's `depth`, so every surface that shows one needs the
 * same two-branch check — `relId` is the API-side twin of this. Returns `null`
 * rather than the bare id when the value was not populated: rendering `47`
 * where a name belongs is worse than rendering nothing, and it is a visible
 * reminder that the query is missing `depth: 1`.
 */
export const relationLabel = (
  value: unknown,
  keys: readonly string[] = ["name", "username", "title"],
): string | null => {
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  for (const key of keys) {
    const found = record[key];
    if (typeof found === "string" && found) return found;
  }
  return null;
};

/** Like {@link relationLabel}, with a dash for anything unresolvable. */
export const relationLabelOrDash = (
  value: unknown,
  keys?: readonly string[],
): string => relationLabel(value, keys) ?? "—";
