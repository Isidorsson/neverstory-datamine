// "Your ranks": every skill of the class line with − / + to set its rank by hand, grouped by class tier.
import type { Build } from "../../lib/skills/build";
import { rankOf, weaponAllows, type Character } from "../../lib/skills/character";
import type { Skill } from "../../lib/skills/data";
import { cx } from "../../ui/primitives";
import { SkillIcon } from "./SkillIcon";

type Props = { character: Character; skills: Skill[]; onChange: (build: Build) => void };

export function RankList({ character, skills, onChange }: Props) {
  const { build } = character;
  const setRanks = (ranks: Record<string, number>) => onChange({ ...build, ranks: { ...build.ranks, ...ranks } });
  const all = (rank: (s: Skill) => number) => setRanks(Object.fromEntries(skills.map((s) => [s.id, rank(s)])));
  const spent = skills.reduce((total, s) => total + rankOf(build, s), 0);
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-1.5 text-xs text-muted">
        <span><span className="font-mono text-accent">{spent}</span> points spent</span>
        <button type="button" onClick={() => all((s) => s.maxRank)} className="ml-auto rounded border border-line px-1.5 py-0.5 hover:bg-raised">Max all</button>
        <button type="button" onClick={() => all(() => 0)} className="rounded border border-line px-1.5 py-0.5 hover:bg-raised">Clear</button>
      </div>
      {character.lineage.map((tier) => {
        const tierSkills = skills.filter((s) => (s.classKey ?? character.lineage[0]?.entity.key) === tier.entity.key);
        if (!tierSkills.length) return null;
        return (
          <div key={tier.entity.key}>
            <div className="text-[11px] text-muted">{tier.name}</div>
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

type StepperProps = { name: string; rank: number; maxRank: number; onChange: (rank: number) => void };

/** − / + with the rank between; Shift-click jumps to 0 or max. */
function RankStepper({ name, rank, maxRank, onChange }: StepperProps) {
  const step = (delta: number) => (event: React.MouseEvent) => onChange(event.shiftKey ? (delta > 0 ? maxRank : 0) : rank + delta);
  const button = "grid size-5 place-items-center rounded border border-line bg-surface text-[11px] hover:bg-raised disabled:opacity-30";
  return (
    <span className="inline-flex items-center gap-1 font-mono text-xs">
      <button type="button" className={button} disabled={rank <= 0} onClick={step(-1)} aria-label={`Lower ${name}`} title="Shift-click: 0">−</button>
      <span className="w-9 text-center">{rank}/{maxRank}</span>
      <button type="button" className={button} disabled={rank >= maxRank} onClick={step(1)} aria-label={`Raise ${name}`} title="Shift-click: max">+</button>
    </span>
  );
}
