// Above the table: search, active filters, column picker, export, compare.
import { useState, type RefObject } from "react";
import type { Column } from "../../lib/columns";
import type { ColumnFilter } from "../../lib/query";
import { Badge, Button, Kbd, SearchInput } from "../../ui/primitives";
import { anchorStyle, popoverStyle } from "./ColumnMenu";

type Props = {
  search: string;
  onSearch: (value: string) => void;
  searchRef: RefObject<HTMLInputElement | null>;
  shown: number;
  total: number;
  filters: Record<string, ColumnFilter>;
  columns: Column[];
  visible: string[];
  onVisible: (ids: string[]) => void;
  onResetColumns: () => void;
  onClearFilter: (id: string | null) => void;
  onExport: () => void;
  compareCount: number;
  onCompare: () => void;
  onClearCompare: () => void;
};

const SEARCH_HELP = "Words match any field. Field conditions: level>=10 slot:mainhand rarity=Legendary critchance>5% (field names or column labels, spaces removed).";

export function Toolbar(props: Props) {
  const { filters, columns } = props;
  const activeFilters = Object.entries(filters);
  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2.5">
      <div className="flex min-w-64 flex-1 items-center gap-2" title={SEARCH_HELP}>
        <SearchInput value={props.search} onChange={props.onSearch} inputRef={props.searchRef} placeholder="Search or filter, e.g. level>=10 slot:mainhand" />
        <Kbd>/</Kbd>
      </div>
      <span className="text-xs text-muted">
        <span className="font-medium text-zinc-200">{props.shown}</span> of {props.total}
      </span>
      {activeFilters.map(([id, filter]) => (
        <button key={id} type="button" onClick={() => props.onClearFilter(id)} title="Remove filter">
          <Badge tone="accent">
            {columns.find((c) => c.id === id)?.label ?? id}: {describeFilter(filter)} ✕
          </Badge>
        </button>
      ))}
      {activeFilters.length > 1 && (
        <button type="button" className="text-xs text-muted hover:text-white" onClick={() => props.onClearFilter(null)}>Clear all</button>
      )}
      <div className="ml-auto flex items-center gap-1.5">
        {props.compareCount > 0 && (
          <>
            <Button active onClick={props.onCompare} title="Compare the checked rows side by side">Compare {props.compareCount}</Button>
            <Button onClick={props.onClearCompare} title="Uncheck all">✕</Button>
          </>
        )}
        <ColumnPicker columns={columns} visible={props.visible} onVisible={props.onVisible} onReset={props.onResetColumns} />
        <Button onClick={props.onExport} title="Download the visible rows and columns as CSV">CSV</Button>
      </div>
    </div>
  );
}

function describeFilter(filter: ColumnFilter): string {
  if (filter.kind === "set") return filter.values.length > 2 ? `${filter.values.length} values` : filter.values.join(", ") || "empty";
  if (filter.min !== null && filter.max !== null) return `${filter.min} to ${filter.max}`;
  return filter.min !== null ? `≥ ${filter.min}` : `≤ ${filter.max}`;
}

function ColumnPicker({ columns, visible, onVisible, onReset }: { columns: Column[]; visible: string[]; onVisible: (ids: string[]) => void; onReset: () => void }) {
  const [search, setSearch] = useState("");
  const shown = new Set(visible);
  const toggle = (id: string) => {
    if (shown.has(id)) onVisible(visible.filter((v) => v !== id));
    else onVisible([...visible, id]);
  };
  const matches = columns.filter((c) => c.kind !== "label" && `${c.label} ${c.id}`.toLowerCase().includes(search.toLowerCase()));
  return (
    <>
      <button type="button" popoverTarget="column-picker" style={anchorStyle("--column-picker")} className="inline-flex h-7 items-center gap-1.5 rounded-md border border-line bg-panel px-2.5 text-xs font-medium text-zinc-300 hover:bg-raised hover:text-white">
        Columns <span className="text-muted">{visible.length}</span>
      </button>
      <div id="column-picker" popover="auto" style={{ ...popoverStyle("--column-picker"), left: "auto", right: "anchor(right)" }} className="w-72 rounded-lg border border-line bg-panel p-3 text-xs text-zinc-200 shadow-2xl shadow-black/50">
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Find column…" className="mb-2 h-7 w-full rounded border border-line bg-surface px-2 focus:border-accent/50 focus:outline-none" />
        <div className="max-h-80 space-y-px overflow-y-auto">
          {matches.map((column) => (
            <label key={column.id} className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 hover:bg-raised" title={column.tooltip ?? column.id}>
              <input type="checkbox" checked={shown.has(column.id)} onChange={() => toggle(column.id)} className="accent-amber-400" />
              <span className="flex-1 truncate">{column.label || "Icon"}</span>
              <span className="font-mono text-[10px] text-muted/60">{column.kind}</span>
            </label>
          ))}
        </div>
        <div className="mt-2 flex justify-between border-t border-line pt-2">
          <button type="button" className="text-muted hover:text-white" onClick={onReset}>Reset to defaults</button>
          <button type="button" className="text-muted hover:text-white" onClick={() => onVisible(columns.map((c) => c.id))}>Show all</button>
        </div>
      </div>
    </>
  );
}
