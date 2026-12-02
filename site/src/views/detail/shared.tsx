// Bits the type-specific detail sections share.
import { formatNumber, formatPercent, humanize } from "../../lib/format";
import type { Entity, Snapshot } from "../../lib/model";
import { parseRef } from "../../lib/refs";

export type SectionProps = { entity: Entity };

export function entityOf(snapshot: Snapshot, value: unknown): Entity | undefined {
  const ref = parseRef(value);
  return ref?.kind === "MonoBehaviour" ? snapshot.byKey.get(ref.name) : undefined;
}

export const num = (value: unknown) => (typeof value === "number" ? value : 0);

export function Stat({ label, value, note }: { label: string; value: unknown; note?: string }) {
  const display = typeof value === "number" ? (label.endsWith("Chance") ? formatPercent(value) : formatNumber(value)) : "—";
  return (
    <div className="rounded-md bg-surface/70 px-2.5 py-1.5 ring-1 ring-line ring-inset">
      <div className="text-[10px] tracking-wide text-muted uppercase">{humanize(label)}</div>
      <div className="font-mono text-sm text-zinc-100">{display}</div>
      {note && <div className="text-[10px] text-subtle">{note}</div>}
    </div>
  );
}
