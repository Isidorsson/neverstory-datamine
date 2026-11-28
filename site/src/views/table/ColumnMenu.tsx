// Per-column popover: sort, filter by value or range, hide.
import { useState, type CSSProperties } from "react";
import type { Column } from "../../lib/columns";
import type { Entity } from "../../lib/model";
import { cellText, type CellContext, type ColumnFilter, type Sort } from "../../lib/query";
import { columnValue } from "../../lib/columns";
import { Button, cx } from "../../ui/primitives";

const SET_FILTER_KINDS = new Set(["enum", "flags", "bool", "ref", "text", "label"]);
const RANGE_KINDS = new Set(["number", "percent", "count"]);

type Props = {
  column: Column;
  entities: Entity[];
  ctx: CellContext;
  sort: Sort | null;
  filter: ColumnFilter | undefined;
  onSort: (sort: Sort | null) => void;
  onFilter: (filter: ColumnFilter | null) => void;
  onHide: () => void;
};

export function anchorStyle(name: string): CSSProperties {
  return { anchorName: name } as CSSProperties;
}

export function popoverStyle(anchor: string): CSSProperties {
  return { positionAnchor: anchor, top: "anchor(bottom)", left: "anchor(left)", margin: "4px 0 0 0", positionTryFallbacks: "flip-inline" } as CSSProperties;
}

export function ColumnMenu({ column, entities, ctx, sort, filter, onSort, onFilter, onHide }: Props) {
  const sorted = sort?.column === column.id ? sort.dir : null;
  return (
    <div className="w-64 space-y-3 text-xs">
      <div className="flex gap-1.5">
        <Button active={sorted === "asc"} onClick={() => onSort(sorted === "asc" ? null : { column: column.id, dir: "asc" })}>↑ Ascending</Button>
        <Button active={sorted === "desc"} onClick={() => onSort(sorted === "desc" ? null : { column: column.id, dir: "desc" })}>↓ Descending</Button>
      </div>
      {SET_FILTER_KINDS.has(column.kind) && <SetFilter column={column} entities={entities} ctx={ctx} filter={filter} onFilter={onFilter} />}
      {RANGE_KINDS.has(column.kind) && <RangeFilter column={column} entities={entities} filter={filter} onFilter={onFilter} />}
      <div className="flex justify-between border-t border-line pt-2">
        <button type="button" className="text-muted hover:text-white" onClick={() => onFilter(null)} disabled={!filter}>Clear filter</button>
        {column.kind !== "label" && <button type="button" className="text-muted hover:text-white" onClick={onHide}>Hide column</button>}
      </div>
    </div>
  );
}

function SetFilter({ column, entities, ctx, filter, onFilter }: { column: Column; entities: Entity[]; ctx: CellContext; filter: ColumnFilter | undefined; onFilter: (f: ColumnFilter | null) => void }) {
  const [search, setSearch] = useState("");
  const counts = new Map<string, number>();
  for (const entity of entities) {
    const text = cellText(entity, column, ctx);
    counts.set(text, (counts.get(text) ?? 0) + 1);
  }
  const selected = new Set(filter?.kind === "set" ? filter.values : []);
  const options = [...counts.entries()]
    .filter(([text]) => text.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const toggle = (value: string) => {
    const next = new Set(selected);
    if (next.has(value)) next.delete(value);
    else next.add(value);
    onFilter(next.size ? { kind: "set", values: [...next] } : null);
  };
  return (
    <div>
      <div className="mb-1.5 font-medium text-muted">Show only</div>
      {counts.size > 8 && (
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Find value…" className="mb-1.5 h-7 w-full rounded border border-line bg-surface px-2 focus:border-accent/50 focus:outline-none" />
      )}
      <div className="max-h-56 space-y-px overflow-y-auto">
        {options.map(([text, count]) => (
          <label key={text} className={cx("flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 hover:bg-raised", selected.has(text) && "bg-accent/10")}>
            <input type="checkbox" checked={selected.has(text)} onChange={() => toggle(text)} className="accent-amber-400" />
            <span className="min-w-0 flex-1 truncate">{text || <em className="text-muted">empty</em>}</span>
            <span className="text-muted">{count}</span>
          </label>
        ))}
      </div>
    </div>
  );
}

function RangeFilter({ column, entities, filter, onFilter }: { column: Column; entities: Entity[]; filter: ColumnFilter | undefined; onFilter: (f: ColumnFilter | null) => void }) {
  const scale = column.kind === "percent" ? 100 : 1;
  const numbers = entities.map((e) => columnValue(e, column.id)).filter((v): v is number => typeof v === "number").map((v) => v * scale);
  const range = filter?.kind === "range" ? filter : { min: null, max: null };
  const set = (key: "min" | "max", text: string) => {
    const value = text.trim() === "" ? null : Number(text);
    const next = { kind: "range" as const, min: range.min, max: range.max, [key]: Number.isNaN(value) ? null : value };
    onFilter(next.min === null && next.max === null ? null : next);
  };
  const lowest = numbers.length ? Math.min(...numbers) : 0;
  const highest = numbers.length ? Math.max(...numbers) : 0;
  return (
    <div>
      <div className="mb-1.5 font-medium text-muted">
        Range {column.kind === "percent" && "(%)"} <span className="text-muted/60">· data spans {Number(lowest.toPrecision(5))} to {Number(highest.toPrecision(5))}</span>
      </div>
      <div className="flex items-center gap-2">
        <input type="number" defaultValue={range.min ?? ""} placeholder="min" onChange={(e) => set("min", e.target.value)} className="h-7 w-full rounded border border-line bg-surface px-2 focus:border-accent/50 focus:outline-none" />
        <span className="text-muted">to</span>
        <input type="number" defaultValue={range.max ?? ""} placeholder="max" onChange={(e) => set("max", e.target.value)} className="h-7 w-full rounded border border-line bg-surface px-2 focus:border-accent/50 focus:outline-none" />
      </div>
    </div>
  );
}
