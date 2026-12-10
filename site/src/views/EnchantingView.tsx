// How enchanting works: odds per level, how many attempts that takes on average, and what each level adds.
import { averageAttempts, enchantOdds, enchantRate } from "../lib/clientMath/enchanting";
import { formatNumber, formatPercent } from "../lib/format";
import { useApp } from "../ui/context";

const FACTS = [
  "A failed attempt spends the gold. The item and its level are kept, and the odds stay the same.",
  `Each level adds ${formatPercent(enchantRate("MainHand"))} of a weapon's or shield's base stats and ${formatPercent(enchantRate("other"))} of other gear's, rounded, and at least 1.`,
  "Health, attack, melee, ranged and spell power and defense grow. Crit, cooldown, mana and rolled bonus lines don't.",
  "Gear with none of those stats is cosmetic and can't be enchanted.",
  "Gold cost rises with the level and the item's value. The server sets it, so it isn't in the game files.",
];

export function EnchantingView() {
  const odds = enchantOdds(useApp().snapshot.version);
  return (
    <div className="h-full overflow-y-auto px-5 py-4">
      <div className="mx-auto max-w-2xl space-y-4">
        <header>
          <h1 className="text-lg font-semibold text-white">Enchanting</h1>
          <p className="text-sm text-muted">Odds from the in-game guide, stat gains from the client's code. The server decides each attempt.</p>
        </header>
        <ul className="list-disc space-y-1 pl-5 text-sm text-zinc-300">{FACTS.map((fact) => <li key={fact}>{fact}</li>)}</ul>
        <table className="w-full rounded-lg border border-line bg-panel/50 text-sm">
          <thead className="text-right text-xs text-muted">
            <tr>
              <th className="px-3 py-2 text-left font-medium">Level</th>
              <th className="px-3 py-2 font-medium">Odds</th>
              <th className="px-3 py-2 font-medium">Attempts for this level</th>
              <th className="px-3 py-2 font-medium">Attempts from +0</th>
            </tr>
          </thead>
          <tbody className="text-right font-mono">
            {odds.map((chance, i) => (
              <tr key={i} className="border-t border-line/50">
                <td className="px-3 py-1 text-left text-zinc-100">+{i + 1}</td>
                <td className="px-3 py-1">{formatPercent(chance)}</td>
                <td className="px-3 py-1">{oneDecimal(1 / chance)}</td>
                <td className="px-3 py-1 text-zinc-100">{oneDecimal(averageAttempts(i + 1, odds))}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="text-[11px] text-muted">Attempts are averages. Single runs vary a lot, most of all at the low odds.</p>
      </div>
    </div>
  );
}

const oneDecimal = (value: number) => formatNumber(Math.round(value * 10) / 10);
