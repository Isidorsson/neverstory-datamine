// Skill planner: who you are on the left, and on the right the order to spend skill points in for one goal.
import { parseBuild, serializeBuild, type Build } from "../../lib/skills/build";
import { playableClasses, resolveCharacter, skillsFor } from "../../lib/skills/character";
import type { Target } from "../../lib/skills/damage";
import { loadSkillData } from "../../lib/skills/data";
import { useApp } from "../../ui/context";
import { EmptyState } from "../../ui/primitives";
import { BuildOrderView } from "./BuildOrderView";
import { BuildPanel } from "./BuildPanel";

export function SkillsView({ query }: { query: string }) {
  const app = useApp();
  const data = loadSkillData(app.snapshot);
  const parsed = parseBuild(query);
  const build: Build = parsed.classKey ? parsed : { ...parsed, classKey: playableClasses(data)[0]?.entity.key ?? "" };
  const character = resolveCharacter(data, build);
  if (!character || data.skills.length === 0) {
    return <EmptyState title="No skills in this snapshot">This version has no SkillDefinition or ClassDefinition data.</EmptyState>;
  }
  const update = (next: Build) => app.go({ view: "skills", build: serializeBuild(next) }, { replace: true });
  const skills = skillsFor(data, character.lineage);
  const record = build.target ? app.snapshot.byKey.get(build.target)?.record : undefined;
  const target: Target = {
    defense: typeof record?.defense === "number" ? record.defense : 0,
    level: typeof record?.level === "number" ? record.level : undefined,
    attackDamage: typeof record?.attackDamage === "number" ? record.attackDamage : undefined,
  };

  return (
    <div className="flex h-full min-h-0">
      <BuildPanel data={data} character={character} skills={skills} onChange={update} />
      <div className="min-w-0 flex-1 overflow-y-auto px-5 py-4">
        <header className="mb-3 flex flex-wrap items-baseline gap-x-3">
          <h1 className="text-lg font-semibold text-white">Skill planner</h1>
          <p className="text-sm text-muted">Pick what you want more of, and the planner lays out which skill to put each point in. Click a point to see why.</p>
        </header>
        <Caveat />
        <BuildOrderView data={data} character={character} skills={skills} target={target} onChange={update} />
      </div>
    </div>
  );
}

function Caveat() {
  return (
    <details className="mb-4 rounded-lg border border-line bg-panel/50 px-3 py-2 text-xs text-muted">
      <summary className="cursor-pointer text-zinc-300">How these numbers are worked out</summary>
      <ul className="mt-2 list-disc space-y-1 pl-5">
        <li>Formulas come from the game client's code: power scales damage by 1 + power/25, crit is folded in as its average, defense mitigates by K/(K+defense) with K = max(60, 4 × your level), magic halves defense.</li>
        <li>Online, the server computes final damage and may differ. The tooltip's +8% per rank is applied by default; turn it off in the build panel if you think the server ignores it.</li>
        <li>"Per second" means per second of cooldown: the most a skill adds if cast every time it is ready. Animation length is not in the data, so casting time is not counted.</li>
        <li>Mana limits damage: over the fight length you pick, your full mana pool plus in-combat regen pays for skills, best damage per mana first. Buff upkeep and potions are not counted.</li>
        <li>In side-view rooms a strike with no target cap of its own (Whirling Blade) hits at most 5 enemies, the server's area cap. Bursts hit everything in their radius.</li>
        <li>Base attack and spell power are 6 + 2 per level, plus gear. Class stat bonuses from the server are not included.</li>
        <li>Skill points come from the server, so the client has no rule for them. The planner assumes one point per level from level 2: levels 2 to 9 go to Adventurer skills, later levels to your job's skills, and each pool is spent only on its own skills.</li>
        <li>The build order counts each buff for the share of time it can be kept up (duration ÷ cooldown). Survival assumes physical hits from an enemy at the target's level (your level with no target). Dodge is not counted: the client never applies it.</li>
        <li>Recovery assumes you rest by your own campfire when you have Campfire. The client scales out-of-combat health regen by max mana, and the planner copies that as written.</li>
      </ul>
    </details>
  );
}
