// Lists inside a snapshot record, read safely: the dump is JSON, so a field typed as a list of rows may be anything.

/** The object rows of a list field, or [] when the value is not a list. */
export function records(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.filter((v): v is Record<string, unknown> => v !== null && typeof v === "object") : [];
}
