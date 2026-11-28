// The entity table: sortable headers with filter menus, typed cells, selection and compare boxes.
import { columnValue, type Column } from "../../lib/columns";
import type { Entity } from "../../lib/model";
import { cellText, type CellContext, type ColumnFilter, type Sort } from "../../lib/query";
import { useApp } from "../../ui/context";
import { AssetImage, cx, rarityClass } from "../../ui/primitives";
import { imageUrl, RefChip } from "../../ui/values";
import { anchorStyle, ColumnMenu, popoverStyle } from "./ColumnMenu";

const NUMERIC = new Set(["number", "percent", "count"]);

type Props = {
  rows: Entity[];
  allRows: Entity[];
  columns: Column[];
  sort: Sort | null;
  filters: Record<string, ColumnFilter>;
  selectedKey: string | undefined;
  compare: Set<string>;
  onSort: (sort: Sort | null) => void;
  onFilter: (columnId: string, filter: ColumnFilter | null) => void;
  onHide: (columnId: string) => void;
  onToggleCompare: (key: string) => void;
};

export function DataTable({ rows, allRows, columns, sort, filters, selectedKey, compare, onSort, onFilter, onHide, onToggleCompare }: Props) {
  const { href, entityRoute, cellContext } = useApp();
  return (
    <table className="w-full border-separate border-spacing-0 text-sm">
      <thead className="sticky top-0 z-10 bg-panel/95 backdrop-blur">
        <tr>
          <th className="w-8 border-b border-line" aria-label="Compare" />
          {columns.map((column, index) => (
            <HeaderCell key={column.id} column={column} index={index} allRows={allRows} ctx={cellContext} sort={sort} filter={filters[column.id]} onSort={onSort} onFilter={(f) => onFilter(column.id, f)} onHide={() => onHide(column.id)} />
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((entity) => {
          const selected = entity.key === selectedKey;
          return (
            <tr key={entity.key} data-key={entity.key} className={cx("group", selected ? "row-selected" : "hover:row-hover")}>
              <td className={cx("border-b border-line/50 pl-3", selected && "shadow-[inset_2px_0_0] shadow-accent")}>
                <input type="checkbox" checked={compare.has(entity.key)} onChange={() => onToggleCompare(entity.key)} title="Add to comparison" className={cx("accent-amber-400", !compare.has(entity.key) && "opacity-0 group-hover:opacity-60")} />
              </td>
              {columns.map((column) => (
                <td key={column.id} className={cx("max-w-72 border-b border-line/50 px-2.5 py-1.5", NUMERIC.has(column.kind) && "text-right", column.kind === "label" && "sticky-name")}>
                  {column.kind === "label" ? (
                    <a href={href(entityRoute(entity))} className={cx("block truncate font-medium", rarityClass(entity.record.rarity) || "text-zinc-100")}>
                      {entity.label}
                    </a>
                  ) : (
                    <Cell entity={entity} column={column} ctx={cellContext} />
                  )}
                </td>
              ))}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function Cell({ entity, column, ctx }: { entity: Entity; column: Column; ctx: CellContext }) {
  const { snapshot } = useApp();
  const value = columnValue(entity, column.id);
  if (value === null || value === undefined || value === "") return <span className="text-muted/40">·</span>;
  switch (column.kind) {
    case "icon":
      return <AssetImage src={entity.icon ? imageUrl(snapshot.assets.url, entity.icon) : null} alt="" size={26} />;
    case "ref":
      return typeof value === "string" ? <RefChip value={value} compact /> : null;
    case "bool":
      return value ? <span className="text-emerald-400">✓</span> : <span className="text-muted/40">·</span>;
    case "enum":
    case "flags":
      return <span className="text-sky-200">{cellText(entity, column, ctx)}</span>;
    case "number":
    case "percent":
    case "count":
      return <span className={cx("font-mono text-[13px]", value === 0 && "text-muted/50")}>{cellText(entity, column, ctx)}</span>;
    default:
      return <span className="block truncate" title={String(value)}>{cellText(entity, column, ctx)}</span>;
  }
}

type HeaderProps = {
  column: Column;
  index: number;
  allRows: Entity[];
  ctx: CellContext;
  sort: Sort | null;
  filter: ColumnFilter | undefined;
  onSort: (sort: Sort | null) => void;
  onFilter: (filter: ColumnFilter | null) => void;
  onHide: () => void;
};

function HeaderCell({ column, index, allRows, ctx, sort, filter, onSort, onFilter, onHide }: HeaderProps) {
  const direction = sort?.column === column.id ? sort.dir : null;
  const popoverId = `col-menu-${index}`;
  const anchor = `--col-${index}`;
  const cycleSort = () => {
    const first = NUMERIC.has(column.kind) ? "desc" : "asc";
    const second = first === "desc" ? "asc" : "desc";
    onSort(direction === null ? { column: column.id, dir: first } : direction === first ? { column: column.id, dir: second } : null);
  };
  if (column.kind === "icon") return <th className="w-10 border-b border-line" />;
  return (
    <th style={anchorStyle(anchor)} className={cx("border-b border-line px-2.5 py-2 text-left text-xs font-medium whitespace-nowrap text-muted", NUMERIC.has(column.kind) && "text-right", column.kind === "label" && "sticky-name-head")}>
      <span className={cx("inline-flex items-center gap-1", NUMERIC.has(column.kind) && "flex-row-reverse")}>
        <button type="button" onClick={cycleSort} title={column.tooltip ? `${column.tooltip}\n\nClick to sort` : "Click to sort"} className={cx("hover:text-white", direction && "text-accent")}>
          {column.label}
          {direction && <span className="ml-1">{direction === "asc" ? "↑" : "↓"}</span>}
        </button>
        <button type="button" popoverTarget={popoverId} title="Sort and filter" className={cx("rounded px-0.5 hover:bg-raised hover:text-white", filter ? "text-accent" : "text-muted/50")}>
          {filter ? "●" : "▾"}
        </button>
      </span>
      <div id={popoverId} popover="auto" style={popoverStyle(anchor)} className="rounded-lg border border-line bg-panel p-3 font-normal text-zinc-200 shadow-2xl shadow-black/50">
        <ColumnMenu column={column} entities={allRows} ctx={ctx} sort={sort} filter={filter} onSort={onSort} onFilter={onFilter} onHide={onHide} />
      </div>
    </th>
  );
}
