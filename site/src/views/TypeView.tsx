// One data type: filterable table on the left, the selected entity on the right.
import { useRef, useState } from "react";
import { typeTitle } from "../lib/catalog";
import { defaultColumnIds, discoverColumns } from "../lib/columns";
import { cellText, runQuery, toCsv, type ColumnFilter, type Sort } from "../lib/query";
import { useApp } from "../ui/context";
import { isStringArray, useHotkeys, usePersistentState } from "../ui/hooks";
import { BackLink, cx, EmptyState } from "../ui/primitives";
import { CompareDialog } from "./CompareDialog";
import { EntityDetail } from "./detail/EntityDetail";
import { DataTable } from "./table/DataTable";
import { Toolbar } from "./table/Toolbar";

const isSort = (value: unknown): value is Sort | null =>
  value === null || (typeof value === "object" && value !== null && "column" in value && "dir" in value);

export function TypeView({ type, selectedKey }: { type: string; selectedKey: string | undefined }) {
  const app = useApp();
  const entities = app.snapshot.types.get(type) ?? [];
  const columns = discoverColumns(type, entities, app.snapshot.typeInfo);
  const defaults = defaultColumnIds(type, columns);
  const [visibleIds, setVisibleIds] = usePersistentState<string[]>(`columns:${type}`, defaults, isStringArray);
  const [sort, setSort] = usePersistentState<Sort | null>(`sort:${type}`, null, isSort);
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState<Record<string, ColumnFilter>>({});
  const [compare, setCompare] = useState<Set<string>>(new Set());
  const [comparing, setComparing] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  const visible = visibleIds.flatMap((id) => columns.find((c) => c.id === id) ?? []);
  const rows = runQuery(entities, columns, { search, filters, sort }, app.cellContext);
  const selected = entities.find((e) => e.key === selectedKey);

  const select = (key: string) => {
    app.go({ view: "type", type, key }, { replace: true });
    requestAnimationFrame(() => document.querySelector(`tr[data-key="${CSS.escape(key)}"]`)?.scrollIntoView({ block: "nearest" }));
  };
  const step = (delta: number) => {
    if (rows.length === 0) return;
    const index = rows.findIndex((r) => r.key === selectedKey);
    const next = rows[Math.min(rows.length - 1, Math.max(0, index === -1 ? 0 : index + delta))];
    if (next) select(next.key);
  };
  const inSearch = (target: HTMLElement) => target === searchRef.current;
  useHotkeys([
    { key: "ArrowDown", allowInInput: inSearch, handler: () => step(1) },
    { key: "ArrowUp", allowInInput: inSearch, handler: () => step(-1) },
    { key: "j", handler: () => step(1) },
    { key: "k", handler: () => step(-1) },
    { key: "/", handler: () => searchRef.current?.focus() },
    { key: "Escape", allowInInput: true, handler: () => (document.activeElement === searchRef.current ? searchRef.current?.blur() : app.go({ view: "type", type }, { replace: true })) },
  ]);

  const setFilter = (id: string, filter: ColumnFilter | null) =>
    setFilters((current) => {
      const next = { ...current };
      if (filter) next[id] = filter;
      else delete next[id];
      return next;
    });
  const exportCsv = () => {
    const exported = visible.filter((c) => c.kind !== "icon");
    const csv = toCsv([exported.map((c) => c.label), ...rows.map((r) => exported.map((c) => cellText(r, c, app.cellContext)))]);
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    link.download = `${type}-${app.version}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
  };
  const toggleCompare = (key: string) =>
    setCompare((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  if (entities.length === 0) return <EmptyState title={`No ${typeTitle(type)} in ${app.version}`} />;
  return (
    <div className="flex h-full min-h-0">
      <div className={cx("flex min-w-0 flex-1 flex-col", selected && "max-md:hidden")}>
        <header className="flex flex-wrap items-baseline gap-x-3 px-4 pt-3">
          <h1 className="text-lg font-semibold text-white">{typeTitle(type)}</h1>
          <span className="font-mono text-xs text-muted">{type}</span>
          {!selected && <span className="ml-auto hidden text-xs text-muted lg:inline">Click a name, or use ↑ ↓ (or j k), to see its details</span>}
        </header>
        <Toolbar
          search={search}
          onSearch={setSearch}
          searchRef={searchRef}
          shown={rows.length}
          total={entities.length}
          filters={filters}
          columns={columns}
          visible={visibleIds}
          onVisible={setVisibleIds}
          onResetColumns={() => setVisibleIds(defaults)}
          onClearFilter={(id) => (id ? setFilter(id, null) : setFilters({}))}
          onExport={exportCsv}
          compareCount={compare.size}
          onCompare={() => setComparing(true)}
          onClearCompare={() => setCompare(new Set())}
        />
        <div className="min-h-0 flex-1 overflow-auto">
          {rows.length === 0 ? (
            <EmptyState title="Nothing matches">Try fewer words, or clear the filters.</EmptyState>
          ) : (
            <DataTable
              rows={rows}
              allRows={entities}
              columns={visible}
              sort={sort}
              filters={filters}
              selectedKey={selectedKey}
              compare={compare}
              onSort={setSort}
              onFilter={setFilter}
              onHide={(id) => setVisibleIds(visibleIds.filter((v) => v !== id))}
              onToggleCompare={toggleCompare}
            />
          )}
        </div>
      </div>
      {selected && (
        <aside className="w-full overflow-y-auto border-line bg-panel/40 md:w-[min(34rem,45vw)] md:shrink-0 md:border-l">
          <BackLink href={app.href({ view: "type", type })}>{typeTitle(type)}</BackLink>
          <EntityDetail key={selected.key} entity={selected} />
        </aside>
      )}
      {comparing && (
        <CompareDialog entities={entities.filter((e) => compare.has(e.key))} onClose={() => setComparing(false)} />
      )}
    </div>
  );
}
