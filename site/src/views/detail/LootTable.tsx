// What a loot table drops, with odds, and the enemies that use it.
import { formatNumber, formatPercent } from "../../lib/format";
import { bossUniqueShare, isBossUnique } from "../../lib/loot/bossPick";
import type { Entity } from "../../lib/model";
import { records as list } from "../../lib/records";
import { useApp } from "../../ui/context";
import { Badge, Section } from "../../ui/primitives";
import { RefChip } from "../../ui/values";
import { EntityLink } from "./links";
import { dropChance, LuckInput, LuckNote, OnePickNote, useLuck } from "./luck";
import { entityOf, num, type SectionProps } from "./shared";

export function LootTableView({ table }: { table: Entity }) {
  const { snapshot } = useApp();
  const record = table.record;
  const share = bossUniqueShare(record, list(record.entries));
  const shown = (e: Record<string, unknown>) => (share !== null && isBossUnique(e) ? share : num(e.chance));
  const entries = list(record.entries).sort((a, b) => shown(b) - shown(a));
  const { percent, luck, setPercent } = useLuck();
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-3">
        {num(record.goldChance) > 0 && (
          <p className="text-sm">
            <span className="text-zinc-100">Gold</span> {formatNumber(num(record.goldMin))} to {formatNumber(num(record.goldMax))},{" "}
            {formatPercent(num(record.goldChance))} of kills
          </p>
        )}
        <span className="ml-auto">
          <LuckInput percent={percent} onChange={setPercent} />
        </span>
      </div>
      <LuckNote luck={luck} />
      <OnePickNote table={table} />
      <table className="w-full text-sm">
        <thead className="text-left text-xs text-muted">
          <tr>
            <th className="py-1 font-medium">Item</th>
            <th className="py-1 text-right font-medium">Qty</th>
            <th className="py-1 text-right font-medium">{luck > 0 ? "Chance → luck ≈" : "Chance"}</th>
            <th className="py-1 pl-2 text-right font-medium">Odds</th>
          </tr>
        </thead>
        <tbody>
          {entries.map((entry, i) => {
            const item = entityOf(snapshot, entry.item);
            const { chance, odds } = dropChance(table, entry, item, luck);
            const qty = num(entry.min) === num(entry.max) ? formatNumber(num(entry.min)) : `${num(entry.min)}–${num(entry.max)}`;
            return (
              <tr key={i} className="border-t border-line/50">
                <td className="py-1">
                  <span className="flex flex-wrap items-center gap-x-1.5">
                    {item ? <EntityLink entity={item} /> : <RefChip value={String(entry.item)} />}
                    {entry.questOnly !== null && entry.questOnly !== undefined && <Badge tone="info" title="Only drops while this quest is active">quest</Badge>}
                    {isBossUnique(entry) && <Badge tone="accent">boss unique</Badge>}
                  </span>
                </td>
                <td className="py-1 text-right font-mono">{qty}</td>
                <td className="py-1 text-right font-mono">{chance}</td>
                <td className="py-1 pl-2 text-right font-mono text-xs whitespace-nowrap text-muted">{odds}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function LootSection({ entity }: SectionProps) {
  const { snapshot } = useApp();
  const droppers = (snapshot.backlinks.get(entity.key) ?? []).filter((b) => b.from.type === "EnemyDefinition");
  return (
    <>
      <Section title="Drops" count={list(entity.record.entries).length}>
        <LootTableView table={entity} />
      </Section>
      {droppers.length > 0 && (
        <Section title="Used by">
          <div className="flex flex-wrap gap-3">{droppers.map((d) => <EntityLink key={d.from.key} entity={d.from} />)}</div>
        </Section>
      )}
    </>
  );
}
