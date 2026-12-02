// XP to each level, your base stats there, and what is worth fighting.
import { FREE_LEVELS_ABOVE, LOSS_PER_LEVEL, MIN_REWARD_SHARE } from "../lib/clientMath/experience";
import { formatNumber, formatPercent } from "../lib/format";
import { FIGHT_LEVEL_GAP, levelRows, roomsWithEnemy, xpCurve, type Fight, type LevelRow } from "../lib/progression";
import { loadSkillData } from "../lib/skills/data";
import type { PlayerBase } from "../lib/skills/formulas";
import { useApp } from "../ui/context";
import { EmptyState } from "../ui/primitives";
import { EntityLink } from "./detail/links";

export function LevelingView() {
  const { snapshot } = useApp();
  const curve = xpCurve(snapshot);
  if (!curve) return <EmptyState title="No XP data in this snapshot" />;
  const { player } = loadSkillData(snapshot).constants;
  const rows = levelRows(snapshot, curve);
  return (
    <div className="h-full overflow-y-auto px-5 py-4">
      <div className="mx-auto max-w-5xl space-y-4">
        <header>
          <h1 className="text-lg font-semibold text-white">Leveling</h1>
          <p className="text-sm text-muted">
            XP to each level up to the cap of {curve.maxLevel}, and the enemies within {FIGHT_LEVEL_GAP} levels of you (or the closest ones).
          </p>
        </header>
        <div className="overflow-x-auto rounded-lg border border-line bg-panel/50">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-muted">
              <tr>
                <th className="px-3 py-2 font-medium">Level</th>
                <th className="px-3 py-2 text-right font-medium">XP to next</th>
                <th className="min-w-52 sm:min-w-72 px-3 py-2 font-medium">What to fight</th>
                <th className="px-3 py-2 text-right font-medium">Total XP</th>
                <th className="px-3 py-2 text-right font-medium" title="Before gear and passives">Health</th>
                <th className="px-3 py-2 text-right font-medium" title="Before gear and passives">Mana</th>
              </tr>
            </thead>
            <tbody>{rows.map((row) => <Row key={row.level} row={row} player={player} />)}</tbody>
          </table>
        </div>
        <p className="text-[11px] text-muted">
          The level curve is the one the client's XP bar shows. XP per kill is the client's offline formula: {formatPercent(LOSS_PER_LEVEL)} less for each level beyond {FREE_LEVELS_ABOVE} that you are above the enemy, down to {formatPercent(MIN_REWARD_SHARE)}. Online, the server awards XP and may differ. Quest XP comes from the server only.
        </p>
      </div>
    </div>
  );
}

function Row({ row, player }: { row: LevelRow; player: PlayerBase }) {
  const levels = row.level - 1;
  return (
    <tr className="border-t border-line/50 align-top">
      <td className="px-3 py-1.5 font-bold text-zinc-100">{row.level}</td>
      <td className="px-3 py-1.5 text-right font-mono">{row.toNext > 0 ? formatNumber(row.toNext) : "cap"}</td>
      <td className="px-3 py-1.5">
        <ul className="space-y-1">{row.fights.map((fight) => <FightLine key={fight.enemy.key} fight={fight} />)}</ul>
      </td>
      <td className="px-3 py-1.5 text-right font-mono text-muted">{formatNumber(row.total)}</td>
      <td className="px-3 py-1.5 text-right font-mono">{formatNumber(player.baseHealth + player.healthPerLevel * levels)}</td>
      <td className="px-3 py-1.5 text-right font-mono">{formatNumber(player.baseMana + player.manaPerLevel * levels)}</td>
    </tr>
  );
}

function FightLine({ fight }: { fight: Fight }) {
  const { snapshot } = useApp();
  const { enemy, xp, kills } = fight;
  return (
    <li className="flex flex-wrap items-center gap-x-3">
      <EntityLink entity={enemy} />
      <span className="font-mono text-xs text-muted">Lv {formatNumber(Number(enemy.record.level))} · {formatNumber(xp)} XP · {formatNumber(kills)} kills</span>
      <span className="text-xs text-subtle">{roomsWithEnemy(snapshot, enemy).map((room) => room.label).join(", ")}</span>
    </li>
  );
}
