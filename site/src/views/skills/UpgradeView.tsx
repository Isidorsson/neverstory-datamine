// Best next point: pick a goal (damage, survival, mana, recovery) and see which skill rank helps it most.
import { formatNumber } from "../../lib/format";
import type { Build } from "../../lib/skills/build";
import { resolveCharacter, type Character } from "../../lib/skills/character";
import type { Target } from "../../lib/skills/damage";
import type { Skill, SkillData } from "../../lib/skills/data";
import { highestRank, ranksAt, sharedRank } from "../../lib/skills/planner";
import { skillKind } from "../../lib/skills/support";
import { GOALS, goalInfo, goalScore, isGoal, rotationManaPerMinute, upgrades, type Goal, type Upgrade } from "../../lib/skills/value";
import { useApp } from "../../ui/context";
import { usePersistentState } from "../../ui/hooks";
import { AssetImage, Badge, cx } from "../../ui/primitives";
import { imageUrl } from "../../ui/values";
import { Toggle } from "./BuildPanel";
import { PlanPoints, RankSlider, RankStepper } from "./RankControls";

type Props = { data: SkillData; character: Character; skills: Skill[]; target: Target; onChange: (build: Build) => void };

type SortColumn = "next" | "perPointToMax" | "now";
const SORT_COLUMNS: { id: SortColumn; label: string; hint: string }[] = [
  { id: "now", label: "Gives now", hint: "What the skill adds at its current rank, compared with not learning it" },
  { id: "next", label: "Next point", hint: "What one more rank adds" },
  { id: "perPointToMax", label: "Per point to max", hint: "Average gain per point from here to max rank" },
];
const isSortColumn = (v: unknown): v is SortColumn => SORT_COLUMNS.some((c) => c.id === v);
const isBool = (v: unknown): v is boolean => typeof v === "boolean";

export function UpgradeView({ data, character, skills, target, onChange }: Props) {
  const [goal, setGoal] = usePersistentState<Goal>("skills.goal", "damage", isGoal);
  const [sort, setSort] = usePersistentState<SortColumn>("skills.upgradeSort", "next", isSortColumn);
  const [showAll, setShowAll] = usePersistentState("skills.upgradeAll", false, isBool);
  const { build } = character;
  const rows = upgrades(data, build, target, goal);
  const visible = rows.filter((r) => showAll || r.now !== 0 || (r.next ?? 0) !== 0 || (r.perPointToMax ?? 0) !== 0);
  const sorted = sortUpgrades(visible, sort);
  const setRank = (skill: Skill, rank: number) =>
    onChange({ ...build, ranks: { ...build.ranks, [skill.id]: Math.min(skill.maxRank, Math.max(0, rank)) } });
  const info = goalInfo(goal);
  const allMaxed = rows.every((r) => r.next === null);

  return (
    <div className="space-y-4">
      <GoalCards data={data} character={character} target={target} goal={goal} onGoal={setGoal} />
      <div className="flex flex-wrap items-center gap-2">
        <RankSlider label="Every skill at rank" value={sharedRank(build, skills)} max={highestRank(skills)} onChange={(n) => onChange({ ...build, ranks: ranksAt(skills, n) })} />
        <PlanPoints key={goal} data={data} build={build} target={target} goal={goal} onApply={(ranks) => onChange({ ...build, ranks })} />
        <span className="ml-auto">
          <Toggle checked={showAll} onChange={setShowAll} label={`Show skills that do nothing for ${info.label.toLowerCase()}`} />
        </span>
      </div>
      <p className="text-xs text-muted">
        {info.hint}. Every skill is ranked by what it adds to that.
        {allMaxed && " Everything is at max rank, so there is no next point: lower ranks with the slider or the − buttons, or plan a number of points."}
      </p>
      <UpgradeTable rows={sorted} goal={goal} level={build.level} sort={sort} onSort={setSort} onRank={setRank} />
    </div>
  );
}

function sortUpgrades(rows: Upgrade[], column: SortColumn): Upgrade[] {
  const value = (r: Upgrade) => r[column];
  return [...rows].sort((a, b) => {
    const x = value(a);
    const y = value(b);
    if (x === null || y === null) return x === y ? b.now - a.now : x === null ? 1 : -1;
    return y - x || (b.perPointToMax ?? 0) - (a.perPointToMax ?? 0) || b.now - a.now;
  });
}

function GoalCards({ data, character, target, goal, onGoal }: { data: SkillData; character: Character; target: Target; goal: Goal; onGoal: (goal: Goal) => void }) {
  const { build } = character;
  const plain = resolveCharacter(data, { ...build, buffs: [] }) ?? character;
  const extra: Partial<Record<Goal, string>> = {};
  const survival = goalScore(data, build, target, "survival");
  if (survival !== null && target.attackDamage) extra.survival = `about ${formatNumber(Math.floor(survival / target.attackDamage))} hits from your target`;
  const spend = rotationManaPerMinute(data, plain, target);
  const regen = goalScore(data, build, target, "mana");
  if (regen !== null && spend > 0) extra.mana = `your rotation spends ${formatNumber(Math.round(spend))} MP/min: regen covers ${formatNumber(Math.round((regen / spend) * 100))}%`;
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] gap-3" role="group" aria-label="Goal">
      {GOALS.map((g) => {
        const score = goalScore(data, build, target, g.id);
        return (
          <button
            key={g.id}
            type="button"
            onClick={() => onGoal(g.id)}
            aria-pressed={goal === g.id}
            title={g.hint}
            className={cx("rounded-lg border px-3 py-2 text-left", goal === g.id ? "border-accent bg-accent/10" : "border-line bg-panel/60 hover:border-zinc-500")}
          >
            <div className={cx("text-[10px] tracking-wide uppercase", goal === g.id ? "text-accent" : "text-muted")}>{g.label}</div>
            <div className="mt-0.5 font-mono text-lg text-white">
              {score === null ? "—" : formatValue(g.id, score)} <span className="text-xs text-muted">{g.unit}</span>
            </div>
            <div className="text-[11px] text-muted">{extra[g.id] ?? g.hint}</div>
          </button>
        );
      })}
    </div>
  );
}

type TableProps = { rows: Upgrade[]; goal: Goal; level: number; sort: SortColumn; onSort: (column: SortColumn) => void; onRank: (skill: Skill, rank: number) => void };

function UpgradeTable({ rows, goal, level, sort, onSort, onRank }: TableProps) {
  const { snapshot, href } = useApp();
  const best = Math.max(0, ...rows.map((r) => r[sort] ?? 0));
  if (!rows.length) return <p className="rounded-lg border border-line px-4 py-6 text-center text-sm text-muted">No skill in this class line helps {goalInfo(goal).label.toLowerCase()}.</p>;
  return (
    <div className="overflow-x-auto rounded-lg border border-line">
      <table className="w-full min-w-[60rem] table-fixed text-sm">
        <colgroup>
          <col style={{ width: "2.75rem" }} />
          <col />
          <col style={{ width: "8rem" }} />
          <col style={{ width: "7rem" }} />
          {SORT_COLUMNS.map((c) => <col key={c.id} style={{ width: "9.5rem" }} />)}
        </colgroup>
        <thead className="bg-panel/80 text-[11px] tracking-wide text-muted uppercase">
          <tr>
            <th className="px-3 py-2 text-right font-medium">#</th>
            <th className="px-3 py-2 text-left font-medium">Skill</th>
            <th className="px-3 py-2 text-left font-medium">Compared</th>
            <th className="px-3 py-2 text-right font-medium">Rank</th>
            {SORT_COLUMNS.map((c) => (
              <th key={c.id} className="p-0 text-right font-medium" aria-sort={sort === c.id ? "descending" : "none"}>
                <button type="button" title={c.hint} onClick={() => onSort(c.id)} className={cx("w-full px-3 py-2 text-right whitespace-nowrap uppercase hover:text-zinc-200", sort === c.id && "text-accent")}>
                  {c.label}
                  <span className="ml-0.5 inline-block w-2">{sort === c.id ? "↓" : ""}</span>
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => {
            const { skill } = row;
            const v = row[sort] ?? 0;
            return (
              <tr key={skill.id} className={cx("border-t border-line/60 hover:bg-raised/30", !row.learnable && "opacity-60")}>
                <td className="px-3 py-2 text-right font-mono text-xs text-muted">{index + 1}</td>
                <td className="px-3 py-2">
                  <div className="flex items-center gap-2.5">
                    <AssetImage src={skill.entity.icon ? imageUrl(snapshot.assets.url, skill.entity.icon) : null} alt="" size={26} />
                    <div className="min-w-0">
                      <a href={href({ view: "type", type: "SkillDefinition", key: skill.entity.key })} className="block truncate font-medium text-zinc-100 hover:underline">{skill.name}</a>
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted">
                        <Badge>{skillKind(skill)}</Badge>
                        {!row.learnable && <span className="text-rose-300">{level < skill.requiredLevel ? `Needs level ${skill.requiredLevel}` : "Needs another weapon"}</span>}
                      </div>
                    </div>
                  </div>
                </td>
                <td className="px-3 py-2">
                  <div className="h-2 overflow-hidden rounded-full bg-raised">
                    <div className="h-full rounded-full bg-accent" style={{ width: `${best > 0 && v > 0 ? (v / best) * 100 : 0}%` }} />
                  </div>
                </td>
                <td className="px-3 py-2 text-right font-mono text-xs text-zinc-300">
                  <RankStepper name={skill.name} rank={row.rank} maxRank={skill.maxRank} onChange={(rank) => onRank(skill, rank)} />
                </td>
                <ValueCell goal={goal} value={row.rank > 0 ? row.now : null} empty="Not learned" active={sort === "now"} />
                <ValueCell goal={goal} value={row.next} empty="Maxed" active={sort === "next"} />
                <ValueCell goal={goal} value={row.perPointToMax} empty="Maxed" active={sort === "perPointToMax"} />
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function ValueCell({ goal, value, empty, active }: { goal: Goal; value: number | null; empty: string; active: boolean }) {
  return (
    <td className={cx("px-3 py-2 text-right font-mono text-xs whitespace-nowrap tabular-nums", active ? "font-semibold text-accent" : "text-zinc-300", value === null && "font-normal text-muted")}>
      {value === null ? empty : formatGain(goal, value)}
    </td>
  );
}

export function formatValue(goal: Goal, value: number): string {
  if (!Number.isFinite(value)) return "∞";
  const { digits } = goalInfo(goal);
  const factor = 10 ** digits;
  return formatNumber(Math.round(value * factor) / factor);
}

/** Gains read the way the goal moves: more damage, HP and mana, fewer seconds of resting. */
export function formatGain(goal: Goal, gain: number): string {
  if (gain === 0) return "0";
  const { unit, lowerIsBetter } = goalInfo(goal);
  const sign = (gain > 0) !== lowerIsBetter ? "+" : "−";
  return `${sign}${formatValue(goal, Math.abs(gain))} ${unit}`;
}

