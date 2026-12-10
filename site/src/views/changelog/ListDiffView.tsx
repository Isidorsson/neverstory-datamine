// A list field's change as items: added, removed, and changed items with identical changes folded into one line.
import { useState } from "react";
import { diffList, itemRef, type ListChangeGroup } from "../../lib/changelog";
import type { FieldChange } from "../../lib/diff";
import { formatPercent, isFractionField } from "../../lib/format";
import { parseRef } from "../../lib/refs";
import { cx } from "../../ui/primitives";
import { fieldLabel } from "../detail/links";
import { Name } from "./Name";
import { Value } from "./Value";

/** Item names shown in a folded line before "and N more". */
const NAMES_SHOWN = 3;

export function ListDiffView({ field, labels }: { field: FieldChange & { before: unknown[]; after: unknown[] }; labels: Map<string, string> }) {
  const diff = diffList(field.before, field.after);
  return (
    <div className="text-zinc-300">
      <div className="text-[11px] text-muted" title={field.path}>{fieldLabel(field.path)}</div>
      <ul className="space-y-0.5">
        {diff.added.map((item, i) => <Row key={`a${i}`} sign="+" className="text-emerald-300"><Item item={item} labels={labels} /></Row>)}
        {diff.removed.map((item, i) => <Row key={`r${i}`} sign="−" className="text-rose-300"><Item item={item} labels={labels} /></Row>)}
        {diff.changed.map((group, i) => <Row key={`c${i}`} sign="~" className="text-accent"><Group group={group} labels={labels} /></Row>)}
      </ul>
    </div>
  );
}

function Row({ sign, className, children }: { sign: string; className: string; children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-2">
      <span className={cx("w-3 shrink-0 text-center font-mono", className)}>{sign}</span>
      <span className="min-w-0">{children}</span>
    </li>
  );
}

/** An item by the entry it refers to, with its other values after it. */
function Item({ item, labels }: { item: unknown; labels: Map<string, string> }) {
  const ref = parseRef(itemRef(item));
  if (!ref) return <Value value={item} />;
  const extras = item !== null && typeof item === "object" ? describe(item as Record<string, unknown>) : [];
  return (
    <span className="inline-flex flex-wrap items-center gap-x-1.5">
      <Name entryKey={ref.name} labels={labels} />
      {extras.length > 0 && <span className="text-xs text-muted">{extras.join(" · ")}</span>}
    </span>
  );
}

function Group({ group, labels }: { group: ListChangeGroup; labels: Map<string, string> }) {
  const [all, setAll] = useState(false);
  const names = all ? group.items : group.items.slice(0, NAMES_SHOWN);
  const hidden = group.items.length - names.length;
  return (
    <span className="inline-flex flex-wrap items-center gap-x-1.5">
      {group.fields.map((f) => (
        <span key={f.path}>
          <span className="text-muted">{fieldLabel(f.path)}</span> {formatted(f.path, f.before)} <span className="text-faint">→</span> {formatted(f.path, f.after)}
        </span>
      ))}
      <span className="text-muted">on</span>
      {names.map((item, i) => {
        const ref = parseRef(itemRef(item));
        return ref ? <Name key={i} entryKey={ref.name} labels={labels} /> : <Value key={i} value={item} />;
      })}
      {hidden > 0 && (
        <button type="button" onClick={() => setAll(true)} className="text-xs text-sky-300 hover:underline">and {hidden} more</button>
      )}
    </span>
  );
}

/** A list item's own values, e.g. a loot entry's "0.136% · ×1–2 · quest only". */
function describe(item: Record<string, unknown>): string[] {
  const parts: string[] = [];
  for (const [key, value] of Object.entries(item)) {
    if (value === null || value === 0 || value === false || key === "min" || key === "max" || parseRef(value)?.name === parseRef(itemRef(item))?.name) continue;
    if (parseRef(value)) parts.push(`${humanKey(key)}`);
    else if (typeof value === "number") parts.push(`${humanKey(key)} ${isFractionField(key) ? formatPercent(value) : value.toLocaleString("en-US")}`);
    else parts.push(`${humanKey(key)} ${String(value)}`);
  }
  const { min, max } = item;
  if (typeof min === "number" && typeof max === "number" && max > 1) parts.push(min === max ? `×${min}` : `×${min}–${max}`);
  return parts;
}

const humanKey = (key: string) => fieldLabel(key).toLowerCase();

function formatted(path: string, value: unknown) {
  const last = path.split(".").at(-1) ?? path;
  if (typeof value === "number" && isFractionField(last)) return <span className="font-mono">{formatPercent(value)}</span>;
  return <Value value={value} />;
}
