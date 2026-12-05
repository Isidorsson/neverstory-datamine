// Skill planner: who you are on the left, and on the right the order to spend skill points in for one goal.
import { parseBuild, serializeBuild, type Build } from "../../lib/skills/build";
import { playableClasses, resolveCharacter, skillsFor } from "../../lib/skills/character";
import { targetFromRecord } from "../../lib/skills/damage";
import { loadSkillData } from "../../lib/skills/data";
import { useApp } from "../../ui/context";
import { EmptyState } from "../../ui/primitives";
import { BuildOrderView } from "./BuildOrderView";
import { BuildPanel } from "./BuildPanel";
import { PlannerNotes } from "./PlannerNotes";

export function SkillsView({ query }: { query: string }) {
  const app = useApp();
  const data = loadSkillData(app.snapshot);
  const parsed = parseBuild(query, data.maxLevel);
  const build: Build = parsed.classKey ? parsed : { ...parsed, classKey: playableClasses(data)[0]?.entity.key ?? "" };
  const character = resolveCharacter(data, build);
  if (!character || data.skills.length === 0) {
    return <EmptyState title="No skills in this snapshot">This version has no SkillDefinition or ClassDefinition data.</EmptyState>;
  }
  const update = (next: Build) => app.go({ view: "skills", build: serializeBuild(next, data.maxLevel) }, { replace: true });
  const skills = skillsFor(data, character.lineage);
  const target = targetFromRecord(build.target ? app.snapshot.byKey.get(build.target)?.record : undefined);

  return (
    <div className="flex h-full min-h-0 flex-col max-md:overflow-y-auto md:flex-row">
      <BuildPanel data={data} character={character} skills={skills} onChange={update} />
      <div className="min-w-0 px-4 py-4 md:flex-1 md:overflow-y-auto md:px-5">
        <header className="mb-3 flex flex-wrap items-baseline gap-x-3">
          <h1 className="text-lg font-semibold text-white">Skill planner</h1>
          <p className="text-sm text-muted">Pick what you want more of, and the planner lays out where each level's skill and attribute points go. Click a level to see why.</p>
        </header>
        <PlannerNotes data={data} lineage={character.lineage} />
        <BuildOrderView data={data} character={character} skills={skills} target={target} onChange={update} />
      </div>
    </div>
  );
}
