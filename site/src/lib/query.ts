// Searching, filtering and sorting entity tables.
import { columnValue, type Column } from "./columns";
import { formatNumber, formatPercent } from "./format";
import type { Entity } from "./model";
import { parseRef } from "./refs";
import type { TypeInfo } from "./typeinfo";

export type ColumnFilter = { kind: "set"; values: string[] } | { kind: "range"; min: number | null; max: number | null };
export type Sort = { column: string; dir: "asc" | "desc" };
export type Query = { search: string; filters: Record<string, ColumnFilter>; sort: Sort | null };
export type CellContext = { typeInfo: TypeInfo; labelOf: (key: string) => string | null };

type Condition = { column: Column; op: ">" | "<" | ">=" | "<=" | "=" | "!=" | ":"; value: string };
type ParsedSearch = { words: string[]; conditions: Condition[] };

const CONDITION = /^([\w.#@]+)(>=|<=|!=|>|<|=|:)(.+)$/;

export function cellText(entity: Entity, column: Column, ctx: CellContext): string {
  const value = columnValue(entity, column.id);
  if (value === null || value === undefined || column.kind === "icon") return "";
  switch (column.kind) {
    case "enum":
    case "flags":
      return typeof value === "number" && column.enumType ? ctx.typeInfo.enumLabel(column.enumType, value) : String(value);
    case "bool":
      return value ? "Yes" : "No";
    case "percent":
      return typeof value === "number" ? formatPercent(value) : String(value);
    case "number":
    case "count":
      return typeof value === "number" ? formatNumber(value) : String(value);
    case "ref": {
      const ref = parseRef(value);
      return ref ? (ctx.labelOf(ref.name) ?? ref.name) : String(value);
    }
    default:
      return String(value);
  }
}

export function sortValue(entity: Entity, column: Column, ctx: CellContext): number | string | null {
  const value = columnValue(entity, column.id);
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "number") return value;
  return cellText(entity, column, ctx).toLowerCase();
}

export function runQuery(entities: Entity[], columns: Column[], query: Query, ctx: CellContext): Entity[] {
  const search = parseSearch(query.search, columns);
  const filtered = entities.filter(
    (entity) => matchesSearch(entity, search, columns, ctx) && matchesFilters(entity, query.filters, columns, ctx),
  );
  const sort = query.sort;
  const sortColumn = sort ? columns.find((c) => c.id === sort.column) : undefined;
  if (!sort || !sortColumn) return filtered;
  const direction = sort.dir === "asc" ? 1 : -1;
  const keyed = filtered.map((entity) => ({ entity, key: sortValue(entity, sortColumn, ctx) }));
  keyed.sort((a, b) => compareKeys(a.key, b.key, direction));
  return keyed.map((k) => k.entity);
}

/** Nulls always sort last, whichever the direction. */
export function compareKeys(a: number | string | null, b: number | string | null, direction: number): number {
  if (a === null || b === null) return a === b ? 0 : a === null ? 1 : -1;
  if (typeof a === "number" && typeof b === "number") return (a - b) * direction;
  return String(a).localeCompare(String(b), undefined, { numeric: true }) * direction;
}

export function parseSearch(text: string, columns: Column[]): ParsedSearch {
  const tokens = text.match(/"[^"]*"|\S+/g) ?? [];
  const words: string[] = [];
  const conditions: Condition[] = [];
  for (const raw of tokens) {
    const token = raw.replace(/^"|"$/g, "");
    const match = raw.startsWith('"') ? null : CONDITION.exec(token);
    const column = match ? findColumn(columns, match[1] ?? "") : undefined;
    if (match && column) conditions.push({ column, op: match[2] as Condition["op"], value: (match[3] ?? "").toLowerCase() });
    else if (token) words.push(token.toLowerCase());
  }
  return { words, conditions };
}

function findColumn(columns: Column[], name: string): Column | undefined {
  const wanted = normalize(name);
  return columns.find((c) => normalize(c.id) === wanted || normalize(c.label) === wanted || normalize(c.id.split(".").at(-1) ?? "") === wanted);
}

function normalize(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9#]/g, "");
}

function matchesSearch(entity: Entity, search: ParsedSearch, columns: Column[], ctx: CellContext): boolean {
  if (search.words.length) {
    const haystack = searchText(entity, columns, ctx);
    if (!search.words.every((word) => haystack.includes(word))) return false;
  }
  return search.conditions.every((condition) => matchesCondition(entity, condition, ctx));
}

function searchText(entity: Entity, columns: Column[], ctx: CellContext): string {
  const record = entity.record;
  const parts = [entity.label, entity.key, record.id, record.description, ...columns.map((c) => cellText(entity, c, ctx))];
  return parts.filter((p) => typeof p === "string").join(" \u0000 ").toLowerCase();
}

function matchesCondition(entity: Entity, { column, op, value }: Condition, ctx: CellContext): boolean {
  const raw = columnValue(entity, column.id);
  const display = cellText(entity, column, ctx).toLowerCase();
  if (op === ":") return display.includes(value);
  const number = Number(value.replace(/%$/, ""));
  const wantsPercent = value.endsWith("%") || column.kind === "percent";
  const actual = typeof raw === "number" ? (wantsPercent && column.kind === "percent" ? raw * 100 : raw) : null;
  if (op === "=" || op === "!=") {
    const equal = actual !== null && !Number.isNaN(number) ? actual === number : display === value;
    return op === "=" ? equal : !equal;
  }
  if (actual === null || Number.isNaN(number)) return false;
  return op === ">" ? actual > number : op === "<" ? actual < number : op === ">=" ? actual >= number : actual <= number;
}

function matchesFilters(entity: Entity, filters: Record<string, ColumnFilter>, columns: Column[], ctx: CellContext): boolean {
  return Object.entries(filters).every(([id, filter]) => {
    const column = columns.find((c) => c.id === id);
    if (!column) return true;
    if (filter.kind === "set") return filter.values.length === 0 || filter.values.includes(cellText(entity, column, ctx));
    const value = columnValue(entity, id);
    if (typeof value !== "number") return filter.min === null && filter.max === null;
    const scaled = column.kind === "percent" ? value * 100 : value;
    return (filter.min === null || scaled >= filter.min) && (filter.max === null || scaled <= filter.max);
  });
}

export function toCsv(rows: string[][]): string {
  const escape = (cell: string) => (/[",\n]/.test(cell) ? `"${cell.replace(/"/g, '""')}"` : cell);
  return rows.map((row) => row.map(escape).join(",")).join("\n");
}
