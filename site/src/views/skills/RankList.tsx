// "Your ranks": every skill of the class line with − / + to set its rank by hand, grouped by class tier with its points.
import type { Build } from "../../lib/skills/build";
import { rankOf, weaponAllows, type Character } from "../../lib/skills/character";
import type { Skill } from "../../lib/skills/data";
import { earnedPoints, spentPoints } from "../../lib/skills/points";
import { buttonClass, buttonLook, cx } from "../../ui/primitives";
import { SkillIcon } from "./SkillIcon";

type Props = { character: Character; skills: Skill[]; onChange: (build: Build) => void };

export function RankList({ character, skills, onChange }: Props) {
  const { build } = character;
  const setRanks = (ranks: Record<string, number>) => onChange({ ...build, ranks: { ...build.ranks, ...ranks } });
  const all = (rank: (s: Skill) => number) => setRanks(Object.fromEntries(skills.map((s) => [s.id, rank(s)])));
  const earned = earnedPoints(character);
  const spent = spentPoints(character, skills, build.ranks);
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-1.5 text-xs text-muted">
        <button type="button" onClick={() => all((s) => s.maxRank)} className={cx(buttonClass("ghost"), "ml-auto")}>Max all</button>
        <button type="button" onClick={() => all(() => 0)} className={buttonClass("ghost")}>Clear</button>
      </div>
      {character.lineage.map((tier) => {
        const tierSkills = skills.filter((s) => (s.classKey ?? character.lineage[0]?.entity.key) === tier.entity.key);
        if (!tierSkills.length) return null;
        return (
          <div key={tier.entity.key}>
            <TierHeader name={tier.name} spent={spent[tier.entity.key] ?? 0} earned={earned[tier.entity.key] ?? 0} level={build.level} />
            <ul>
              {tierSkills.map((s) => {
                const usable = build.level >= s.requiredLevel && weaponAllows(s, character.weapon);
                const rank = rankOf(build, s);
                return (
                  <li key={s.id} className={cx("flex items-center gap-2 py-0.5", !usable && "opacity-50")} title={usable ? undefined : build.level < s.requiredLevel ? `Unlocks at level ${s.requiredLevel}` : "Needs another weapon"}>
                    <SkillIcon skill={s} size={20} dim={rank === 0} />
                    <span className="min-w-0 flex-1 truncate text-xs text-zinc-200">{s.name}</span>
                    <RankStepper name={s.name} rank={rank} maxRank={s.maxRank} onChange={(r) => setRanks({ [s.id]: Math.min(s.maxRank, Math.max(0, r)) })} />
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </div>
  );
}

function TierHeader({ name, spent, earned, level }: { name: string; spent: number; earned: number; level: number }) {
  const over = spent > earned;
  return (
    <div className="flex items-baseline justify-between text-[11px] text-muted" title={over ? `Level ${level} gives only ${earned} ${name} points` : `${earned - spent} of ${earned} ${name} points left`}>
      <span>{name}</span>
      <span className={cx("font-mono", over ? "text-rose-300" : "text-muted")}>
        {spent}/{earned} points{over && " · too many"}
      </span>
    </div>
  );
}

/** shown: the text between the buttons; "rank/max" by default. */
type StepperProps = { name: string; rank: number; maxRank: number; shown?: string; onChange: (rank: number) => void };

/** − / + with the rank between; Shift-click jumps to 0 or max. */
export function RankStepper({ name, rank, maxRank, shown, onChange }: StepperProps) {
  const step = (delta: number) => (event: React.MouseEvent) => onChange(event.shiftKey ? (delta > 0 ? maxRank : 0) : rank + delta);
  const button = cx(buttonLook(), "btn-sm grid size-5 place-items-center p-0 text-[11px]");
  return (
    <span className="inline-flex items-center gap-1 font-mono text-xs">
      <button type="button" className={button} disabled={rank <= 0} onClick={step(-1)} aria-label={`Lower ${name}`} title="Shift-click: 0">−</button>
      <span className="w-9 text-center">{shown ?? `${rank}/${maxRank}`}</span>
      <button type="button" className={button} disabled={rank >= maxRank} onClick={step(1)} aria-label={`Raise ${name}`} title="Shift-click: max">+</button>
    </span>
  );
}
