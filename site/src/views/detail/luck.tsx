// Luck on drop odds: the shared Luck input, base vs. with-luck chance cells, and the luck an item can roll.
import type { ReactNode } from "react";
import { formatOdds, formatPercent } from "../../lib/format";
import { bossUniqueCount, bossUniqueShare, isBossUnique, isGuaranteedGear } from "../../lib/loot/bossPick";
import {
  assumedDropChance,
  LUCK_CAP,
  luckAppliesTo,
  luckLineChance,
  luckLineRange,
  rarityChance,
  ROLLED_RARITIES,
  RARITIES,
  type GearShape,
} from "../../lib/loot/luck";
import type { Entity } from "../../lib/model";
import { records } from "../../lib/records";
import { usePersistentState } from "../../ui/hooks";
import { Badge, rarityClass, Section } from "../../ui/primitives";

const MAX_LUCK_PERCENT = LUCK_CAP * 100;
const ASSUMPTION =
  "Assumes chance × (1 + luck), capped at 100%. The client never applies luck to drops (OfflineLoot.Roll uses the raw chance); " +
  "online the realm server rolls drops and its luck formula is not in the client. Gold, quantity and rarity are shown unchanged.";

const isLuckPercent = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= MAX_LUCK_PERCENT;

/** Luck in percent (as the game shows it), persisted so every drop view uses the same value. */
export function useLuck() {
  const [percent, setPercent] = usePersistentState("drop-luck-percent", 0, isLuckPercent);
  return { percent, luck: percent / 100, setPercent };
}

export function LuckInput({ percent, onChange }: { percent: number; onChange: (percent: number) => void }) {
  return (
    <label className="inline-flex items-center gap-1.5 text-xs text-muted" title={ASSUMPTION}>
      Luck
      <input
        type="number"
        min={0}
        max={MAX_LUCK_PERCENT}
        step={1}
        value={percent}
        onChange={(e) => {
          const next = e.currentTarget.valueAsNumber;
          onChange(Number.isFinite(next) ? Math.min(MAX_LUCK_PERCENT, Math.max(0, next)) : 0);
        }}
        aria-label="Luck percent"
        className="h-6 w-14 rounded border border-line bg-panel px-1.5 text-right font-mono text-zinc-100 focus:border-accent/60 focus:outline-none"
      />
      %
    </label>
  );
}

export function LuckNote({ luck }: { luck: number }) {
  if (luck <= 0) return null;
  return (
    <p className="text-xs text-muted">
      <Badge tone="info">approx.</Badge> {ASSUMPTION}
    </p>
  );
}

const ONE_PICK = "This boss gives each player exactly one piece of gear, so luck is not applied to its gear rows.";

/** Whether luck can change this row: false for gear on a guaranteedGear boss table. */
export function rowTakesLuck(table: Entity, item: Entity | undefined): boolean {
  const isGear = item?.type === "EquipmentDefinition" && !(typeof item.record.cosmetic === "number" && item.record.cosmetic > 0);
  return luckAppliesTo({ guaranteedGear: isGuaranteedGear(table.record), isGear });
}

/** "5%" or, with luck, "5% →" over "6.2%" (stacked to fit narrow detail panes). Rows luck can't touch stay as is. */
export function LuckChance({ chance, luck, takesLuck = true }: { chance: number; luck: number; takesLuck?: boolean }) {
  if (luck <= 0) return <>{formatPercent(chance)}</>;
  if (!takesLuck) return <span title={ONE_PICK}>{formatPercent(chance)} <span className="text-[11px] text-muted">· 1 pick</span></span>;
  return (
    <span title={ASSUMPTION} className="inline-flex flex-col items-end leading-tight whitespace-nowrap">
      <span className="text-[11px] text-muted">{formatPercent(chance)} →</span>
      <span className="text-sky-300">{formatPercent(assumedDropChance(chance, luck))}</span>
    </span>
  );
}

export function luckOdds(chance: number, luck: number, takesLuck = true): string {
  return formatOdds(takesLuck ? assumedDropChance(chance, luck) : chance) ?? "";
}

const BOSS_SHARE =
  "The boss's own items share its boss-item chance. The realm server picks, so this assumes an even pick between them.";

/** A loot row's chance and odds cells: a boss item's share of the one guaranteed pick, else the row chance with luck. */
export function dropChance(table: Entity, entry: Record<string, unknown>, item: Entity | undefined, luck: number): { chance: ReactNode; odds: string } {
  const share = isBossUnique(entry) ? bossUniqueShare(table.record, records(table.record.entries)) : null;
  if (share !== null) return { chance: <span title={BOSS_SHARE}>≈{formatPercent(share)}</span>, odds: formatOdds(share) ?? "" };
  const chance = typeof entry.chance === "number" ? entry.chance : 0;
  const takesLuck = rowTakesLuck(table, item);
  return { chance: <LuckChance chance={chance} luck={luck} takesLuck={takesLuck} />, odds: luckOdds(chance, luck, takesLuck) };
}

/** A guaranteedGear boss: one piece of gear per player, split between its own items and normal gear. */
export function OnePickNote({ table }: { table: Entity }) {
  const { bossUniqueChance } = table.record;
  if (!isGuaranteedGear(table.record)) return null;
  const uniques = bossUniqueCount(records(table.record.entries));
  const share = typeof bossUniqueChance === "number" ? formatPercent(bossUniqueChance) : "part";
  return (
    <p className="text-xs text-muted">
      Every player this boss rewards gets exactly one piece of gear: {uniques > 0 ? `one of its ${uniques} boss items ${share} of the time, otherwise ` : ""}
      normal gear for its level. The realm server makes the pick, so boss item odds marked ≈ assume an even pick, the listed
      chances on other gear rows may not be what the server uses, and luck is not applied to gear rows.
    </p>
  );
}

/** Body and underwear slots, which are character looks rather than dropped gear. */
const LOOK_SLOTS = new Set([0, 10, 11, 12]);

function gearShape(record: Record<string, unknown>): GearShape | null {
  const { slot, weaponType, requiredLevel, cosmetic } = record;
  if (typeof slot !== "number" || typeof weaponType !== "number" || typeof requiredLevel !== "number") return null;
  if ((typeof cosmetic === "number" && cosmetic > 0) || LOOK_SLOTS.has(slot)) return null;
  return { slot, weaponType, requiredLevel };
}

/** No item has base luck: it only appears as a random bonus line when gear drops at Uncommon or better. */
export function EquipmentLuckSection({ entity }: { entity: Entity }) {
  const gear = gearShape(entity.record);
  if (!gear) return null;
  return (
    <Section title="Luck rolls">
      <p className="mb-2 text-xs text-muted">
        Base stats carry no luck on any item. When this drops with a rarity, each bonus line has a 1 in 10 chance to be luck
        (OfflineLoot.RollLines, scaled by level and slot). Luck from all equipped gear adds up, capped at +100%. These are the
        client's offline rules; online the realm server rolls the lines.
      </p>
      <table className="w-full text-sm">
        <thead className="text-left text-xs text-muted">
          <tr>
            <th className="py-1 font-medium">Rarity</th>
            <th className="py-1 pl-3 text-right font-medium" title="Share of dropped gear at this rarity (LootRules.RarityChance)">Drop share</th>
            <th className="py-1 pl-3 text-right font-medium" title="Chance at least one bonus line is luck">Has luck</th>
            <th className="py-1 pl-3 text-right font-medium">Luck per line</th>
          </tr>
        </thead>
        <tbody>
          {ROLLED_RARITIES.map((rarity) => {
            const [min, max] = luckLineRange(gear, rarity);
            return (
              <tr key={rarity} className="border-t border-line/50">
                <td className={`py-1 ${rarityClass(RARITIES.indexOf(rarity))}`}>{rarity}</td>
                <td className="py-1 pl-3 text-right font-mono">{formatPercent(rarityChance(rarity))}</td>
                <td className="py-1 pl-3 text-right font-mono">{formatPercent(luckLineChance(rarity))}</td>
                <td className="py-1 pl-3 text-right font-mono whitespace-nowrap">+{formatPercent(min)}–{formatPercent(max)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Section>
  );
}
