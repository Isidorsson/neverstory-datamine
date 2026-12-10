// The changelog: each version's data changes against the one before, grouped so they read as notes.
import { diffData, diffValues, type FieldChange } from "./diff";
import { toEntities } from "./model";
import { parseRef } from "./refs";
import type { Rec, VersionEntry } from "./schemas";

/** A field that changed on at least this many entries of one type, all in the same way, reads as one line. */
export const BULK_MIN = 5;

export type BulkKind = "new-field" | "dropped-field" | "same";
export type BulkChange = { path: string; kind: BulkKind; items: { key: string; before: unknown; after: unknown }[] };
export type EntryChange = { key: string; fields: FieldChange[] };
export type TypeChanges = { type: string; added: string[]; removed: string[]; bulk: BulkChange[]; changed: EntryChange[] };
export type Totals = { added: number; removed: number; changed: number };
export type VersionChanges = { types: TypeChanges[]; totals: Totals; labels: Map<string, string> };

export function versionChanges(before: Map<string, Rec[]>, after: Map<string, Rec[]>): VersionChanges {
  const types = diffData(before, after).map((d) => groupChanges(d.type, d.added, d.removed, d.changed));
  return { types, totals: totalsOf(types), labels: new Map([...labelsOf(before), ...labelsOf(after)]) };
}

/** Pulls fields that changed the same way on many entries out of the per-entry lists. */
export function groupChanges(type: string, added: string[], removed: string[], changed: EntryChange[]): TypeChanges {
  const byPath = new Map<string, { key: string; before: unknown; after: unknown }[]>();
  for (const entry of changed) {
    for (const f of entry.fields) byPath.set(f.path, [...(byPath.get(f.path) ?? []), { key: entry.key, before: f.before, after: f.after }]);
  }
  const bulk = [...byPath.entries()].flatMap(([path, items]) => {
    const kind = bulkKind(items);
    return kind ? [{ path, kind, items }] : [];
  });
  const bulked = new Set(bulk.map((b) => b.path));
  const rest = changed
    .map((entry) => ({ key: entry.key, fields: entry.fields.filter((f) => !bulked.has(f.path)) }))
    .filter((entry) => entry.fields.length > 0);
  return { type, added, removed, bulk, changed: rest };
}

function bulkKind(items: { before: unknown; after: unknown }[]): BulkKind | null {
  if (items.length < BULK_MIN) return null;
  if (items.every((i) => i.before == null)) return "new-field";
  if (items.every((i) => i.after == null)) return "dropped-field";
  const first = items[0];
  const same = (i: { before: unknown; after: unknown }) => JSON.stringify(i.before) === JSON.stringify(first?.before) && JSON.stringify(i.after) === JSON.stringify(first?.after);
  return items.every(same) ? "same" : null;
}

/** Percent change between two numbers, or null when it does not apply. */
export function percentChange(before: unknown, after: unknown): number | null {
  if (typeof before !== "number" || typeof after !== "number" || before === 0 || before === after) return null;
  return ((after - before) / Math.abs(before)) * 100;
}

/** Strings at least this long read better as a word diff than as "before → after". */
export const LONG_TEXT = 40;
/** Past this many word pairs the diff is not worth computing; callers show both texts instead. */
const MAX_WORD_PAIRS = 40_000;

export type WordPart = { text: string; kind: "same" | "added" | "removed" };

/** Word-level diff of two texts (longest common subsequence), or null when they are too long to diff. */
export function diffWords(before: string, after: string): WordPart[] | null {
  const a = before.split(/(\s+)/);
  const b = after.split(/(\s+)/);
  if (a.length * b.length > MAX_WORD_PAIRS) return null;
  // common[i * width + j]: length of the longest common run of a[i..] and b[j..].
  const width = b.length + 1;
  const common = new Int32Array((a.length + 1) * width);
  const at = (i: number, j: number) => common[i * width + j] ?? 0;
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      common[i * width + j] = a[i] === b[j] ? at(i + 1, j + 1) + 1 : Math.max(at(i + 1, j), at(i, j + 1));
    }
  }
  const parts: WordPart[] = [];
  const push = (text: string, kind: WordPart["kind"]) => {
    const last = parts.at(-1);
    if (last?.kind === kind) last.text += text;
    else if (text) parts.push({ text, kind });
  };
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    const wordA = a[i] ?? "";
    const wordB = b[j] ?? "";
    if (i < a.length && j < b.length && wordA === wordB) {
      push(wordA, "same");
      i++;
      j++;
    } else if (j < b.length && (i >= a.length || at(i, j + 1) >= at(i + 1, j))) {
      push(wordB, "added");
      j++;
    } else {
      push(wordA, "removed");
      i++;
    }
  }
  return parts;
}

export type ListItemChange = { item: unknown; fields: FieldChange[] };
/** Items whose fields all changed the same way, as one line. */
export type ListChangeGroup = { fields: FieldChange[]; items: unknown[] };
export type ListDiff = { added: unknown[]; removed: unknown[]; changed: ListChangeGroup[] };

/**
 * Item-level diff of two lists: items are matched by the reference they hold (a loot entry's item, a shop
 * line's item) or by their value, so an inserted item reads as one addition instead of every later index changing.
 */
export function diffList(before: unknown[], after: unknown[]): ListDiff {
  const left = keyed(before);
  const right = keyed(after);
  const added = [...right].filter(([key]) => !left.has(key)).map(([, item]) => item);
  const removed = [...left].filter(([key]) => !right.has(key)).map(([, item]) => item);
  const groups = new Map<string, ListChangeGroup>();
  for (const [key, item] of right) {
    if (!left.has(key)) continue;
    const fields = diffValues(left.get(key), item, "");
    if (!fields.length) continue;
    const signature = JSON.stringify(fields);
    const group = groups.get(signature) ?? { fields, items: [] };
    group.items.push(item);
    groups.set(signature, group);
  }
  return { added, removed, changed: [...groups.values()] };
}

/** The reference an item stands for, if it holds one. */
export function itemRef(item: unknown): string | null {
  if (parseRef(item)) return item as string;
  if (item === null || typeof item !== "object" || Array.isArray(item)) return null;
  return Object.values(item).find((v): v is string => parseRef(v) !== null) ?? null;
}

function keyed(items: unknown[]): Map<string, unknown> {
  const seen = new Map<string, number>();
  const out = new Map<string, unknown>();
  for (const item of items) {
    const base = itemRef(item) ?? JSON.stringify(item);
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    out.set(`${base}#${n}`, item);
  }
  return out;
}

/** Keeps only the changes whose entry, field or type matches the search. */
export function filterChanges(changes: VersionChanges, needle: string): VersionChanges {
  const q = needle.trim().toLowerCase();
  if (!q) return changes;
  const hit = (key: string) => key.toLowerCase().includes(q) || (changes.labels.get(key) ?? "").toLowerCase().includes(q);
  const types = changes.types
    .map((t) => {
      if (t.type.toLowerCase().includes(q)) return t;
      return {
        ...t,
        added: t.added.filter(hit),
        removed: t.removed.filter(hit),
        bulk: t.bulk
          .map((b) => (b.path.toLowerCase().includes(q) ? b : { ...b, items: b.items.filter((i) => hit(i.key)) }))
          .filter((b) => b.items.length > 0),
        changed: t.changed.filter((c) => hit(c.key) || c.fields.some((f) => f.path.toLowerCase().includes(q))),
      };
    })
    .filter((t) => t.added.length || t.removed.length || t.bulk.length || t.changed.length);
  return { ...changes, types, totals: totalsOf(types) };
}

/** When the pipeline captured a version's data, if it recorded that. */
export function capturedAt(entry: VersionEntry): string | null {
  const at = entry.manifest.steps?.data?.finished_at;
  return typeof at === "string" ? at : null;
}

function totalsOf(types: TypeChanges[]): Totals {
  return types.reduce(
    (t, d) => ({ added: t.added + d.added.length, removed: t.removed + d.removed.length, changed: t.changed + changedCount(d) }),
    { added: 0, removed: 0, changed: 0 },
  );
}

/** Entries with any change, counting those whose only changes were folded into a bulk line. */
function changedCount(t: TypeChanges): number {
  return new Set([...t.changed.map((c) => c.key), ...t.bulk.flatMap((b) => b.items.map((i) => i.key))]).size;
}

function labelsOf(data: Map<string, Rec[]>): [string, string][] {
  return [...data.entries()].flatMap(([type, records]) => toEntities(type, records).map((entity): [string, string] => [entity.key, entity.label]));
}
