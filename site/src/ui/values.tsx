// Schema-aware rendering of record values: references become links, enums show names.
import { Fragment } from "react";
import { formatNumber, formatPercent, humanize, isFractionField } from "../lib/format";
import { parseRef } from "../lib/refs";
import { useApp } from "./context";
import { AssetImage, Badge, cx } from "./primitives";

type Owner = { className: string; path: string };

export function RefChip({ value, compact }: { value: string; compact?: boolean }) {
  const { snapshot, href } = useApp();
  const ref = parseRef(value);
  if (!ref) return <span className="font-mono text-xs">{value}</span>;
  const entity = ref.kind === "MonoBehaviour" ? snapshot.byKey.get(ref.name) : undefined;
  if (entity) {
    const icon = entity.icon ? imageUrl(snapshot.assets.url, entity.icon) : null;
    return (
      <a
        href={href({ view: "type", type: entity.type, key: entity.key })}
        title={`${entity.type} · ${entity.key}`}
        className="inline-flex max-w-full items-center gap-1.5 rounded px-1 py-0.5 text-sky-300 hover:bg-sky-500/10 hover:text-sky-200"
      >
        {icon && <AssetImage src={icon} alt="" size={compact ? 16 : 18} />}
        <span className="truncate">{entity.label}</span>
      </a>
    );
  }
  const image = snapshot.assets.url(ref.kind, ref.name);
  if (image) {
    return (
      <a href={image} target="_blank" rel="noreferrer" title={`${ref.kind}: ${ref.name}`} className="group inline-flex items-center gap-1.5 hover:text-white">
        <AssetImage src={image} alt={ref.name} size={compact ? 18 : 32} className="checkerboard" />
        {!compact && <span className="truncate font-mono text-xs text-muted group-hover:text-zinc-200">{ref.name}</span>}
      </a>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 font-mono text-xs text-muted" title={ref.kind}>
      <span className="text-muted/60">{ref.kind}:</span>
      <span className="truncate text-zinc-300">{ref.name}</span>
    </span>
  );
}

export function imageUrl(url: (kind: string, name: string) => string | null, refText: string): string | null {
  const ref = parseRef(refText);
  return ref ? url(ref.kind, ref.name) : null;
}

export function ValueView({ value, owner, depth = 0, hideEmpty = false }: { value: unknown; owner: Owner; depth?: number; hideEmpty?: boolean }) {
  if (value === null || value === undefined || value === "") return <span className="text-muted/60">—</span>;
  if (typeof value === "string") {
    if (parseRef(value)) return <RefChip value={value} />;
    return <span className={cx("break-words", value.length > 80 && "whitespace-pre-wrap text-zinc-300")}>{value}</span>;
  }
  if (typeof value === "number" || typeof value === "boolean") return <ScalarView value={value} owner={owner} />;
  if (Array.isArray(value)) return <ArrayView items={value} owner={owner} depth={depth} hideEmpty={hideEmpty} />;
  if (typeof value === "object") {
    const record = value as Record<string, unknown>;
    if (isColor(record)) return <ColorView color={record} />;
    if (isVector(record)) return <span className="font-mono text-xs">({Object.values(record).map((v) => formatNumber(Number(v))).join(", ")})</span>;
    return <FieldList record={record} owner={owner} depth={depth + 1} hideEmpty={hideEmpty} />;
  }
  return <span>{String(value)}</span>;
}

function ScalarView({ value, owner }: { value: number | boolean; owner: Owner }) {
  const { snapshot } = useApp();
  const info = snapshot.typeInfo.describe(owner.className, owner.path);
  const number = Number(value);
  if ((info.kind === "enum" || info.kind === "flags") && info.enumType) {
    return (
      <span className="inline-flex items-center gap-1.5">
        <Badge tone="info">{snapshot.typeInfo.enumLabel(info.enumType, number)}</Badge>
        <span className="font-mono text-[10px] text-muted/60">{number}</span>
      </span>
    );
  }
  if (info.kind === "bool" || typeof value === "boolean") {
    return number ? <Badge tone="good">Yes</Badge> : <span className="text-muted">No</span>;
  }
  const field = owner.path.split(".").at(-1)?.replace(/\[\d+\]$/, "") ?? "";
  if (isFractionField(field)) return <span className="font-mono">{formatPercent(number)}</span>;
  return <span className="font-mono">{formatNumber(number)}</span>;
}

function ArrayView({ items, owner, depth, hideEmpty }: { items: unknown[]; owner: Owner; depth: number; hideEmpty: boolean }) {
  if (items.length === 0) return <span className="text-muted/60">none</span>;
  const objects = items.every((item) => item !== null && typeof item === "object" && !Array.isArray(item));
  if (!objects) {
    return (
      <div className="flex flex-wrap gap-1.5">
        {items.map((item, i) => (
          <ValueView key={i} value={item} owner={{ ...owner, path: `${owner.path}[${i}]` }} depth={depth} />
        ))}
      </div>
    );
  }
  const rows = items as Record<string, unknown>[];
  const keys = [...new Set(rows.flatMap(Object.keys))];
  const flat = keys.length <= 8 && rows.every((row) => Object.values(row).every((v) => v === null || typeof v !== "object" || isVector(v as Record<string, unknown>) || isColor(v as Record<string, unknown>)));
  if (flat) return <MiniTable rows={rows} keys={keys} owner={owner} />;
  return (
    <div className="space-y-2">
      {rows.map((row, i) => (
        <div key={i} className="rounded-md border border-line bg-surface/60 p-2">
          <div className="mb-1 font-mono text-[10px] text-muted">#{i + 1}</div>
          <FieldList record={row} owner={{ ...owner, path: `${owner.path}[${i}]` }} depth={depth + 1} hideEmpty={hideEmpty} />
        </div>
      ))}
    </div>
  );
}

function MiniTable({ rows, keys, owner }: { rows: Record<string, unknown>[]; keys: string[]; owner: Owner }) {
  return (
    <div className="overflow-x-auto rounded-md border border-line">
      <table className="w-full text-xs">
        <thead className="bg-raised/50 text-left text-muted">
          <tr>
            {keys.map((key) => (
              <th key={key} className="px-2 py-1 font-medium whitespace-nowrap">{humanize(key)}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i} className="border-t border-line/60">
              {keys.map((key) => (
                <td key={key} className="px-2 py-1 align-top">
                  <ValueView value={row[key]} owner={{ className: owner.className, path: `${owner.path}.${key}` }} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function FieldList({ record, owner, depth = 0, hideEmpty = false, omit }: { record: Record<string, unknown>; owner: Owner; depth?: number; hideEmpty?: boolean; omit?: Set<string> }) {
  const { snapshot } = useApp();
  const entries = Object.entries(record).filter(([key, value]) => !key.startsWith("_") && !omit?.has(key) && !(hideEmpty && isEmpty(value)));
  if (entries.length === 0) return <span className="text-muted/60">{hideEmpty ? "all empty" : "—"}</span>;
  return (
    <dl className={cx("grid grid-cols-[minmax(7rem,max-content)_1fr] gap-x-4 gap-y-1.5 text-sm", depth > 0 && "border-l border-line pl-3")}>
      {entries.map(([key, value]) => {
        const path = owner.path ? `${owner.path}.${key}` : key;
        const spec = snapshot.typeInfo.describe(owner.className, path).spec;
        return (
          <Fragment key={key}>
            {spec?.header && depth === 0 && (
              <div className="col-span-2 mt-2 text-[10px] font-semibold tracking-wider text-accent/80 uppercase first:mt-0">{spec.header}</div>
            )}
            <dt className="pt-0.5 text-xs text-muted" title={[key, spec?.type, spec?.tooltip].filter(Boolean).join(" · ")}>
              {humanize(key)}
              {spec?.tooltip && <span className="ml-1 cursor-help text-muted/50">ⓘ</span>}
            </dt>
            <dd className="min-w-0">
              <ValueView value={value} owner={{ className: owner.className, path }} depth={depth} hideEmpty={hideEmpty} />
            </dd>
          </Fragment>
        );
      })}
    </dl>
  );
}

export function isEmpty(value: unknown): boolean {
  if (value === null || value === undefined || value === "" || value === 0 || value === false) return true;
  if (Array.isArray(value)) return value.length === 0;
  if (typeof value === "object") return Object.values(value).every(isEmpty);
  return false;
}

function isVector(value: Record<string, unknown>): boolean {
  const keys = Object.keys(value).join(",");
  return keys === "x,y" || keys === "x,y,z" || keys === "x,y,z,w";
}

function isColor(value: Record<string, unknown>): boolean {
  return Object.keys(value).join(",") === "r,g,b,a";
}

function ColorView({ color }: { color: Record<string, unknown> }) {
  const channel = (c: unknown) => Math.round(Math.min(1, Math.max(0, Number(c))) * 255);
  const hex = `#${[color.r, color.g, color.b].map((c) => channel(c).toString(16).padStart(2, "0")).join("")}`;
  const hdr = [color.r, color.g, color.b].some((c) => Number(c) > 1);
  return (
    <span className="inline-flex items-center gap-2 font-mono text-xs">
      <span className="size-4 rounded ring-1 ring-line" style={{ background: hex, opacity: Number(color.a ?? 1) }} />
      {hex}
      {hdr && <Badge title="Channel values above 1 (HDR glow)">HDR</Badge>}
    </span>
  );
}
