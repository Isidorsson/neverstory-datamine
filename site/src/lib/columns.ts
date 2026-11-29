// Table columns: discovered from the records, typed with schema.json, defaulted per type.
import { DEFAULT_COLUMNS, ignoredFields } from "./catalog";
import { humanize, isFractionField } from "./format";
import type { Entity } from "./model";
import { formatPercent } from "./format";
import { ITEM_TYPES, SELL_RATIO, sellPrice } from "./prices";
import { parseRef } from "./refs";
import type { TypeInfo } from "./typeinfo";

export type ColumnKind = "icon" | "label" | "text" | "number" | "percent" | "enum" | "flags" | "bool" | "ref" | "count";

export type Column = { id: string; label: string; kind: ColumnKind; enumType?: string; tooltip?: string };

const ICON_COLUMN: Column = { id: "@icon", label: "", kind: "icon" };
const LABEL_COLUMN: Column = { id: "@label", label: "Name", kind: "label" };
const SELL_COLUMN: Column = {
  id: "@sellPrice",
  label: "Sells for",
  kind: "number",
  tooltip: `Gold a merchant pays: ${formatPercent(SELL_RATIO)} of the price, rounded down, at least 1. 0 means merchants won't buy it.`,
};
const NESTED_SKIP = /^(x|y|z|w|r|g|b|a)$/; // vectors and colors are not useful as columns
const MAX_DEFAULT = 9;

/** The raw value behind a column. "list#" is the length of an array field. */
export function columnValue(entity: Entity, id: string): unknown {
  if (id === "@label") return entity.label;
  if (id === "@icon") return entity.icon;
  if (id === "@sellPrice") return sellPrice(entity.record);
  if (id.endsWith("#")) {
    const list = readPath(entity.record, id.slice(0, -1));
    return Array.isArray(list) ? list.length : null;
  }
  if (ignoredFields(entity.type, entity.record).has(id)) return null;
  return readPath(entity.record, id);
}

export function readPath(record: unknown, path: string): unknown {
  let current: unknown = record;
  for (const segment of path.split(".")) {
    if (current === null || typeof current !== "object" || Array.isArray(current)) return undefined;
    current = (current as Record<string, unknown>)[segment];
  }
  return current;
}

export function discoverColumns(type: string, entities: Entity[], typeInfo: TypeInfo): Column[] {
  const ids = new Set<string>();
  for (const entity of entities) {
    for (const [key, value] of Object.entries(entity.record)) {
      if (key.startsWith("_")) continue;
      if (Array.isArray(value)) ids.add(`${key}#`);
      else if (value !== null && typeof value === "object") {
        for (const [inner, innerValue] of Object.entries(value)) {
          if (!NESTED_SKIP.test(inner) && isScalar(innerValue)) ids.add(`${key}.${inner}`);
        }
      } else ids.add(key);
    }
  }
  const hasIcon = entities.some((e) => e.icon);
  const usedSomewhere = (id: string) => entities.some((e) => !ignoredFields(type, e.record).has(id));
  const discovered = [...ids].filter(usedSomewhere).map((id) => describeColumn(type, id, entities, typeInfo));
  const sells = ITEM_TYPES.has(type) && entities.some((e) => sellPrice(e.record) !== null);
  return [...(hasIcon ? [ICON_COLUMN] : []), LABEL_COLUMN, ...(sells ? [SELL_COLUMN] : []), ...discovered];
}

export function defaultColumnIds(type: string, columns: Column[]): string[] {
  const available = new Set(columns.map((c) => c.id));
  const preset = DEFAULT_COLUMNS[type]?.filter((id) => available.has(id));
  if (preset?.length) return preset;
  const fallback = columns.filter((c) => !c.id.startsWith("@") && c.id !== "m_Name").slice(0, MAX_DEFAULT);
  return [...(available.has("@icon") ? ["@icon"] : []), "@label", ...fallback.map((c) => c.id)];
}

function describeColumn(type: string, id: string, entities: Entity[], typeInfo: TypeInfo): Column {
  const label = id.endsWith("#") ? `${humanize(id.slice(0, -1))} (count)` : humanize(id);
  if (id.endsWith("#")) return { id, label, kind: "count" };
  const info = typeInfo.describe(type, id);
  const tooltip = info.spec?.tooltip;
  const base = { id, label, ...(tooltip ? { tooltip } : {}) };
  if ((info.kind === "enum" || info.kind === "flags") && info.enumType) return { ...base, kind: info.kind, enumType: info.enumType };
  if (info.kind === "bool") return { ...base, kind: "bool" };
  const sample = entities.map((e) => columnValue(e, id)).find((v) => v !== null && v !== undefined);
  if (typeof sample === "number") return { ...base, kind: isFractionField(id.split(".").at(-1) ?? id) ? "percent" : "number" };
  if (parseRef(sample) || info.kind === "ref") return { ...base, kind: "ref" };
  return { ...base, kind: "text" };
}

function isScalar(value: unknown): boolean {
  return value === null || ["string", "number", "boolean"].includes(typeof value);
}
