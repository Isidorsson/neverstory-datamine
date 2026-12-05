// "How these numbers are worked out": the planner's assumptions, with every number taken from the data or the formulas.
import { ATTRIBUTES } from "../../lib/skills/attributes";
import type { GameClass, SkillData } from "../../lib/skills/data";
import { BELT_SKILL_TARGETS, MITIGATION_FLOOR, MITIGATION_PER_LEVEL, POWER_DIVISOR, RANK_POWER_STEP } from "../../lib/skills/formulas";
import { ATTRIBUTE_POINTS_PER_LEVEL, FIRST_POINT_LEVEL, SKILL_POINTS_PER_LEVEL, tierRanges } from "../../lib/skills/points";

/** "One skill point per level from level 2: levels 2 to 9 go to Adventurer skills, levels 10 to 15 to Warrior skills. ..." */
export function pointRuleText(lineage: GameClass[], maxLevel: number): string {
  const ranges = tierRanges(lineage, maxLevel).filter((r) => r.points > 0);
  const parts = ranges.map((r) => `${r.from === r.to ? `level ${r.from}` : `levels ${r.from} to ${r.to}`} to ${r.tier.name} skills`);
  const perLevel = SKILL_POINTS_PER_LEVEL === 1 ? "One skill point" : `${SKILL_POINTS_PER_LEVEL} skill points`;
  return `${perLevel} per level from level ${FIRST_POINT_LEVEL}: ${parts.join(", ")}, each pool spent only on its own skills. ${ATTRIBUTE_POINTS_PER_LEVEL} attribute points per level.`;
}

export function PlannerNotes({ data, lineage }: { data: SkillData; lineage: GameClass[] }) {
  const p = data.constants.player;
  const rankPercent = Math.round(RANK_POWER_STEP * 100);
  return (
    <details className="mb-4 rounded-lg border border-line bg-panel/50 px-3 py-2 text-xs text-muted">
      <summary className="cursor-pointer text-zinc-300">How these numbers are worked out</summary>
      <ul className="mt-2 list-disc space-y-1 pl-5">
        <li>Formulas come from the game client's code: power scales damage by 1 + power/{POWER_DIVISOR}, crit is folded in as its average, defense mitigates by K/(K+defense) with K = max({MITIGATION_FLOOR}, {MITIGATION_PER_LEVEL} × your level), magic halves defense.</li>
        <li>Online, the server computes final damage and may differ. The tooltip's +{rankPercent}% per rank is applied by default; turn it off in the build panel if you think the server ignores it.</li>
        <li>"Per second" means per second of cooldown: the most a skill adds if cast every time it is ready. Animation length is not in the data, so casting time is not counted.</li>
        <li>Mana limits damage: over the fight length you pick, your full mana pool plus in-combat regen pays for skills, best damage per mana first. Buff upkeep and potions are not counted.</li>
        <li>In side-view rooms a strike with no target cap of its own hits at most {BELT_SKILL_TARGETS} enemies, the server's area cap. Bursts hit everything in their radius.</li>
        <li>Base attack power is {p.baseAttack} + {p.attackPerLevel} per level and spell power {p.baseSpell} + {p.spellPerLevel} per level, plus gear and attributes. Class stat bonuses from the server are not included.</li>
        <li>The level cap is {data.maxLevel}, from the client. Skill and attribute points come from the server, so the client has no rule for skill points. The planner assumes: {pointRuleText(lineage, data.maxLevel)}</li>
        <li>Attribute points follow the client's attribute window: {ATTRIBUTES.map((a) => `${a.label} ${a.effect}`).join("; ")}. The server applies them, so it may differ.</li>
        <li>The order walks your levels one at a time. Each level's points go where they help most at that level, with that level's base stats and best gear; a skill can only take a point once the level unlocks it, and points nothing can use carry over.</li>
        <li>The build order counts each buff for the share of time it can be kept up (duration ÷ cooldown). Survival assumes physical hits from an enemy at the target's level (your level with no target). Dodge is not counted: the client never applies it.</li>
        <li>Recovery assumes you rest by your own campfire when you have Campfire. The client scales out-of-combat health regen by max mana, and the planner copies that as written.</li>
      </ul>
    </details>
  );
}
