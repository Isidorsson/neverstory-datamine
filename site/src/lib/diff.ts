// Field-level differences between two versions of the data.
import type { Rec } from "./schemas";

export type FieldChange = { path: string; before: unknown; after: unknown };
export type TypeDiff = { type: string; added: string[]; removed: string[]; changed: { key: string; fields: FieldChange[] }[] };

const IGNORED_KEYS = new Set(["_asset"]); // path ids move between builds without meaning anything

export function diffData(before: Map<string, Rec[]>, after: Map<string, Rec[]>): TypeDiff[] {
  const types = [...new Set([...before.keys(), ...after.keys()])].sort();
  return types
    .map((type) => diffType(type, keyed(before.get(type) ?? []), keyed(after.get(type) ?? [])))
    .filter((d) => d.added.length || d.removed.length || d.changed.length);
}

export function diffType(type: string, before: Map<string, Rec>, after: Map<string, Rec>): TypeDiff {
  const added = [...after.keys()].filter((k) => !before.has(k)).sort();
  const removed = [...before.keys()].filter((k) => !after.has(k)).sort();
  const changed = [...after.keys()]
    .filter((k) => before.has(k))
    .sort()
    .map((key) => ({ key, fields: diffValues(before.get(key), after.get(key), "") }))
    .filter((c) => c.fields.length > 0);
  return { type, added, removed, changed };
}

export function diffValues(before: unknown, after: unknown, path: string): FieldChange[] {
  if (isObject(before) && isObject(after)) {
    const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])].sort();
    return keys
      .filter((key) => !IGNORED_KEYS.has(key))
      .flatMap((key) => diffValues(before[key], after[key], path ? `${path}.${key}` : key));
  }
  if (Array.isArray(before) && Array.isArray(after) && before.length === after.length) {
    return before.flatMap((item, i) => diffValues(item, after[i], `${path}[${i}]`));
  }
  return JSON.stringify(before) === JSON.stringify(after) ? [] : [{ path, before, after }];
}

/** Leaf values by dotted path, for side-by-side comparison. */
export function flatten(value: unknown, path = "", out = new Map<string, unknown>()): Map<string, unknown> {
  if (isObject(value)) {
    for (const [key, item] of Object.entries(value)) {
      if (!IGNORED_KEYS.has(key)) flatten(item, path ? `${path}.${key}` : key, out);
    }
  } else if (Array.isArray(value) && value.some((item) => isObject(item) || Array.isArray(item))) {
    value.forEach((item, i) => flatten(item, `${path}[${i}]`, out));
  } else {
    out.set(path, value);
  }
  return out;
}

function keyed(records: Rec[]): Map<string, Rec> {
  return new Map(records.map((r, i) => [String(r.m_Name ?? r.id ?? `#${i}`), r]));
}

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
