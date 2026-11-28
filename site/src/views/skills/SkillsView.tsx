// Skill planner: pick a class, level, weapon and ranks, then see talents, damage rankings and support value.
import { parseBuild, serializeBuild, type Build } from "../../lib/skills/build";
import { playableClasses, resolveCharacter, skillsFor } from "../../lib/skills/character";
import { loadSkillData } from "../../lib/skills/data";
import { useApp } from "../../ui/context";
import { usePersistentState } from "../../ui/hooks";
import { cx, EmptyState } from "../../ui/primitives";
import { BuildPanel } from "./BuildPanel";
import { DamageRanking } from "./DamageRanking";
import { SupportList } from "./SupportList";
import { TalentWindow } from "./TalentWindow";

const TABS = [
  { id: "talents", label: "Talents" },
  { id: "damage", label: "Damage ranking" },
  { id: "support", label: "Buffs, passives & sustain" },
] as const;
type TabId = (typeof TABS)[number]["id"];
const isTab = (value: unknown): value is TabId => TABS.some((t) => t.id === value);

export function SkillsView({ query }: { query: string }) {
  const app = useApp();
  const [tab, setTab] = usePersistentState<TabId>("skills.tab", "talents", isTab);
  const data = loadSkillData(app.snapshot);
  const parsed = parseBuild(query);
  const build: Build = parsed.classKey ? parsed : { ...parsed, classKey: playableClasses(data)[0]?.entity.key ?? "" };
  const character = resolveCharacter(data, build);
  if (!character || data.skills.length === 0) {
    return <EmptyState title="No skills in this snapshot">This version has no SkillDefinition or ClassDefinition data.</EmptyState>;
  }
  const update = (next: Build) => app.go({ view: "skills", build: serializeBuild(next) }, { replace: true });
  const skills = skillsFor(data, character.lineage);
  const targetEntity = build.target ? app.snapshot.byKey.get(build.target) : undefined;
  const target = { defense: typeof targetEntity?.record.defense === "number" ? targetEntity.record.defense : 0 };

  return (
    <div className="flex h-full min-h-0">
      <BuildPanel data={data} character={character} onChange={update} />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line px-5 pt-3">
          <h1 className="text-lg font-semibold text-white">Skill planner</h1>
          <nav className="flex gap-1" aria-label="Planner sections">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={cx("-mb-px border-b-2 px-3 py-2 text-sm", tab === t.id ? "border-accent font-medium text-accent" : "border-transparent text-muted hover:text-zinc-200")}
              >
                {t.label}
              </button>
            ))}
          </nav>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          <Caveat />
          {tab === "talents" && <TalentWindow data={data} character={character} skills={skills} onChange={update} />}
          {tab === "damage" && <DamageRanking data={data} character={character} skills={skills} target={target} onChange={update} />}
          {tab === "support" && <SupportList data={data} character={character} skills={skills} target={target} onChange={update} />}
        </div>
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
        <li>Base attack and spell power are 6 + 2 per level, plus gear. Class stat bonuses from the server are not included.</li>
      </ul>
    </details>
  );
}
