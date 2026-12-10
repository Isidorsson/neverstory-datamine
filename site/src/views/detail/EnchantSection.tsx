// A gear page's enchanting table: its stats at +0 to +10.
import { enchantableStats, enchantGain, enchantOdds, enchantRate, MAX_ENCHANT } from "../../lib/clientMath/enchanting";
import { formatNumber, formatPercent, humanize } from "../../lib/format";
import { useApp } from "../../ui/context";
import { Section } from "../../ui/primitives";
import { num, type SectionProps } from "./shared";

const LEVELS = Array.from({ length: MAX_ENCHANT + 1 }, (_, i) => i);

export function EnchantSection({ entity }: SectionProps) {
  const { snapshot, href } = useApp();
  const stats = entity.record.stats;
  const raised = enchantableStats(stats !== null && typeof stats === "object" ? { ...stats } : {});
  if (!raised.length) return null;
  const rate = enchantRate(snapshot.typeInfo.enumLabel("EquipmentSlot", num(entity.record.slot)));
  const odds = enchantOdds(snapshot.version);
  return (
    <Section title="Enchanting" actions={<a href={href({ view: "enchanting" })} className="text-xs text-sky-300 hover:underline">How it works</a>}>
      <table className="w-full text-sm">
        <thead className="text-right text-xs text-muted">
          <tr>
            <th className="py-1 text-left font-medium">Level</th>
            {raised.map(([stat]) => <th key={stat} className="py-1 font-medium">{humanize(stat)}</th>)}
            <th className="py-1 font-medium" title="Chance to reach this level from the one before, as the in-game guide states it">Odds</th>
          </tr>
        </thead>
        <tbody className="text-right font-mono">
          {LEVELS.map((level) => (
            <tr key={level} className="border-t border-line/50">
              <td className="py-0.5 text-left text-muted">+{level}</td>
              {raised.map(([stat, base]) => <td key={stat} className="py-0.5 text-zinc-100">{formatNumber(base + enchantGain(base, level, rate))}</td>)}
              <td className="py-0.5 text-xs text-muted">{level > 0 ? formatPercent(odds[level - 1] ?? 0) : ""}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-[11px] text-muted">Rolled bonus lines don't change. The odds are the in-game guide's; the server decides each attempt.</p>
    </Section>
  );
}
