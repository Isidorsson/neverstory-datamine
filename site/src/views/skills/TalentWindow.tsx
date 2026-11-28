// The talent window: one card per skill, grouped by class tier, with rank buttons and the in-game tooltip lines.
import type { Build } from "../../lib/skills/build";
import { rankOf, weaponAllows, type Character } from "../../lib/skills/character";
import type { GameClass, Skill, SkillData } from "../../lib/skills/data";
import { highestRank, ranksAt, sharedRank } from "../../lib/skills/planner";
import { nextPointLines, skillLines } from "../../lib/skills/support";
import { useApp } from "../../ui/context";
import { AssetImage, Badge, cx } from "../../ui/primitives";
import { imageUrl } from "../../ui/values";
import { RankSlider } from "./RankControls";

type Props = { data: SkillData; character: Character; skills: Skill[]; onChange: (build: Build) => void };

export function TalentWindow({ data, character, skills, onChange }: Props) {
  const { build } = character;
  const setRanks = (ranks: Record<string, number>) => onChange({ ...build, ranks });
  const setRank = (skill: Skill, rank: number) => setRanks({ ...build.ranks, [skill.id]: Math.min(skill.maxRank, Math.max(0, rank)) });
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
        <span className="rounded-md border border-line bg-panel/60 px-2 py-1 text-zinc-200">
          <span className="font-mono text-accent">{skills.reduce((total, s) => total + rankOf(build, s), 0)}</span> points spent
        </span>
        <span>Click + / − to rank skills. Shift-click jumps to max or 0. Not sure where to start? The Best next point tab tells you.</span>
        <span className="ml-auto">
          <RankSlider label="Every skill at rank" value={sharedRank(build, skills)} max={highestRank(skills)} onChange={(n) => setRanks(ranksAt(skills, n))} />
        </span>
      </div>
      {character.lineage.map((gameClass) => (
        <Tier
          key={gameClass.entity.key}
          gameClass={gameClass}
          skills={skills.filter((s) => (s.classKey ?? character.lineage[0]?.entity.key) === gameClass.entity.key)}
          data={data}
          character={character}
          onRank={setRank}
        />
      ))}
    </div>
  );
}

function Tier({ gameClass, skills, data, character, onRank }: { gameClass: GameClass; skills: Skill[]; data: SkillData; character: Character; onRank: (skill: Skill, rank: number) => void }) {
  const spent = skills.reduce((total, s) => total + rankOf(character.build, s), 0);
  return (
    <section>
      <h2 className="mb-2 flex items-baseline gap-3 text-sm font-semibold text-white">
        {gameClass.name}
        <span className="text-xs font-normal text-muted">
          {spent} points in {skills.length} skills{gameClass.requiredLevel > 1 ? ` · from level ${gameClass.requiredLevel}` : ""}
        </span>
      </h2>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(17rem,1fr))] gap-3">
        {skills.map((skill) => (
          <SkillCard key={skill.entity.key} skill={skill} data={data} character={character} onRank={onRank} />
        ))}
      </div>
    </section>
  );
}

function SkillCard({ skill, data, character, onRank }: { skill: Skill; data: SkillData; character: Character; onRank: (skill: Skill, rank: number) => void }) {
  const { snapshot, href } = useApp();
  const rank = rankOf(character.build, skill);
  const locked = character.build.level < skill.requiredLevel;
  const wrongWeapon = !weaponAllows(skill, character.weapon);
  const step = (delta: number) => (event: React.MouseEvent) => onRank(skill, event.shiftKey ? (delta > 0 ? skill.maxRank : 0) : rank + delta);
  const next = nextPointLines(skill, rank);
  return (
    <article className={cx("flex flex-col rounded-lg border bg-panel/60 p-3", rank > 0 && !locked ? "border-line" : "border-line/50 opacity-70")}>
      <header className="flex items-start gap-2.5">
        <AssetImage src={skill.entity.icon ? imageUrl(snapshot.assets.url, skill.entity.icon) : null} alt="" size={36} />
        <div className="min-w-0 flex-1">
          <a href={href({ view: "type", type: "SkillDefinition", key: skill.entity.key })} className="font-medium text-white hover:underline">{skill.name}</a>
          <div className="mt-0.5 flex flex-wrap gap-1">
            <Badge>{skill.effect}</Badge>
            {skill.requiredLevel > 1 && <Badge tone={locked ? "bad" : "default"}>Lv {skill.requiredLevel}</Badge>}
            {skill.weapons.length > 0 && <Badge tone={wrongWeapon ? "bad" : "default"}>{skill.weapons.map(data.weaponName).join(" / ")}</Badge>}
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <span className="font-mono text-sm text-accent">{rank}/{skill.maxRank}</span>
          <span className="flex gap-1">
            <RankButton label="−" disabled={rank <= 0} onClick={step(-1)} />
            <RankButton label="+" disabled={rank >= skill.maxRank} onClick={step(1)} />
          </span>
        </div>
      </header>
      {skill.description && <p className="mt-2 text-xs text-muted">{skill.description}</p>}
      <ul className="mt-2 space-y-0.5 text-xs text-zinc-200">
        {skillLines(skill, rank, data).map((line) => <li key={line}>{line}</li>)}
      </ul>
      {next.length > 0 && (
        <p className="mt-2 border-t border-line/60 pt-1.5 text-[11px] text-emerald-300/90">Next point: {next.join(", ")}</p>
      )}
    </article>
  );
}

function RankButton({ label, disabled, onClick }: { label: string; disabled: boolean; onClick: (event: React.MouseEvent) => void }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      aria-label={label === "+" ? "Add a rank" : "Remove a rank"}
      className="grid size-6 place-items-center rounded border border-line bg-surface font-mono text-sm hover:bg-raised disabled:opacity-30"
    >
      {label}
    </button>
  );
}
