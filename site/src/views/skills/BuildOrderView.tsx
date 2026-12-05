// The planner's main view: pick a goal, get the level-by-level order to spend skill and attribute points in.
import { useMemo, useState } from "react";
import { ATTRIBUTES } from "../../lib/skills/attributes";
import type { Build } from "../../lib/skills/build";
import type { Character } from "../../lib/skills/character";
import type { Target } from "../../lib/skills/damage";
import type { Skill, SkillData } from "../../lib/skills/data";
import { buildOrder, orderSteps, skippedSkills, type BuildOrder, type OrderStart, type SkipReason } from "../../lib/skills/order";
import { skillTier } from "../../lib/skills/points";
import { goalInfo, isGoal, type Goal } from "../../lib/skills/value";
import { usePersistentState } from "../../ui/hooks";
import { buttonClass, cx } from "../../ui/primitives";
import { GoalPicker } from "./goals";
import { LevelDetail } from "./LevelDetail";
import { OrderGrid } from "./OrderGrid";
import { pointRuleText } from "./PlannerNotes";

const STARTS: { id: OrderStart; label: string; hint: string }[] = [
  { id: "scratch", label: "From scratch", hint: "Plan every level up to yours, starting with nothing learned" },
  { id: "current", label: "From my build", hint: "Spend what is unspent at your level, then plan every level up to the cap" },
];
const isStart = (v: unknown): v is OrderStart => STARTS.some((s) => s.id === v);

type Props = { data: SkillData; character: Character; skills: Skill[]; target: Target; onChange: (build: Build) => void };

export function BuildOrderView({ data, character, skills, target, onChange }: Props) {
  const { build } = character;
  const [goal, setGoal] = usePersistentState<Goal>("skills.goal", "damage", isGoal);
  const [start, setStart] = usePersistentState<OrderStart>("skills.start", "scratch", isStart);
  const [picked, setPicked] = useState<number | null>(null);
  // Planning runs the damage model thousands of times; picking a column must not redo it.
  const order = useMemo(() => buildOrder(data, build, target, goal, start), [data, build, target, goal, start]);
  const n = order.columns.length;
  const at = picked !== null && picked <= n ? picked : n;
  const choose = <T,>(set: (value: T) => void) => (value: T) => {
    set(value);
    setPicked(null);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-lg border border-line bg-panel/50 px-4 py-3 text-sm">
        <GoalPicker goal={goal} onPick={choose(setGoal)} />
        <div className="flex gap-1" role="group" aria-label="Start from">
          {STARTS.map((s) => (
            <button key={s.id} type="button" title={s.hint} onClick={() => choose(setStart)(s.id)} aria-pressed={start === s.id} className={buttonClass(start === s.id ? "primary" : "secondary")}>
              {s.label}
            </button>
          ))}
        </div>
        <CopyOrder order={order} goal={goal} />
        <Budget order={order} rule={pointRuleText(character.lineage, data.maxLevel)} />
      </div>

      {n === 0 || orderSteps(order).length === 0 ? (
        <p className="rounded-lg border border-line px-4 py-6 text-center text-sm text-muted">{emptyMessage(order, start, build.level, data.maxLevel)}</p>
      ) : (
        <>
          <OrderGrid order={order} skills={skills} goal={goal} at={at} onPick={setPicked} />
          <LevelDetail data={data} build={build} skills={skills} target={target} goal={goal} order={order} at={at} onUse={onChange} />
        </>
      )}
      <Skipped data={data} character={character} order={order} />
    </div>
  );
}

function emptyMessage(order: BuildOrder, start: OrderStart, level: number, maxLevel: number): string {
  if (order.columns.length > 0) return `No point helps any goal ${start === "current" ? "from your build" : "for this build"}.`;
  if (start === "scratch") return `Level ${level} gives no points yet.`;
  return level >= maxLevel ? `Every point is spent and level ${maxLevel} is the cap: nothing left to plan.` : "Nothing left to plan.";
}

/** "Levels 2 to 15 give 8 Adventurer and 6 Warrior skill points and 42 attribute points." */
function Budget({ order, rule }: { order: BuildOrder; rule: string }) {
  const first = order.columns[0]?.level;
  const last = order.columns.at(-1)?.level;
  if (first === undefined || last === undefined) return null;
  const parts = order.budget.filter((b) => b.points > 0).map((b) => `${b.points} ${b.tier.name}`);
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}` : (parts[0] ?? "no");
  const levels = first === last ? `Level ${first}` : `Levels ${first} to ${last}`;
  const now = first === order.startLevel ? " (counting what you have unspent now)" : "";
  return (
    <p className="w-full text-xs text-muted" title={rule}>
      {levels}{now} give {list} skill points and {order.attributePoints} attribute points.
    </p>
  );
}

function tierName(character: Character, skill: Skill): string {
  const key = skillTier(character, skill);
  return character.lineage.find((t) => t.entity.key === key)?.name ?? "skill";
}

function CopyOrder({ order, goal }: { order: BuildOrder; goal: Goal }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(orderText(order, goal));
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch (error) {
      console.warn("Clipboard unavailable", error);
    }
  };
  return (
    <button type="button" onClick={() => void copy()} disabled={!orderSteps(order).length} className={cx(buttonClass("ghost"), "ml-auto")}>
      {copied ? "Copied" : "Copy order as text"}
    </button>
  );
}

/** One line per level: "Level 10: Heavy Slash → rank 1, +3 Strength". */
function orderText(order: BuildOrder, goal: Goal): string {
  return order.columns
    .filter((c) => c.steps.length > 0)
    .map((c) => {
      const skills = c.steps.flatMap((s) => (s.kind === "skill" ? [`${s.skill.name} → rank ${s.rank}${s.goal === goal ? "" : ` (for ${goalInfo(s.goal).label.toLowerCase()})`}`] : []));
      const attributes = ATTRIBUTES.flatMap((a) => {
        const count = c.steps.filter((s) => s.kind === "attribute" && s.attribute === a.id).length;
        return count ? [`+${count} ${a.label}`] : [];
      });
      return `Level ${c.level}: ${[...skills, ...attributes].join(", ")}`;
    })
    .join("\n");
}

function Skipped({ data, character, order }: { data: SkillData; character: Character; order: BuildOrder }) {
  const skipped = skippedSkills(data, character, order);
  const leftovers = [
    ...order.budget.flatMap((b) => {
      const left = order.left.skills[b.tier.entity.key] ?? 0;
      return left > 0 ? [`${left} ${b.tier.name} point${left === 1 ? "" : "s"}`] : [];
    }),
    ...(order.left.attributes > 0 ? [`${order.left.attributes} attribute point${order.left.attributes === 1 ? "" : "s"}`] : []),
  ];
  if (!skipped.length && !leftovers.length) return null;
  const why: Record<SkipReason, (s: Skill) => string> = {
    level: (s) => `unlocks at level ${s.requiredLevel}`,
    weapon: (s) => `needs ${s.weapons.map((w) => data.weaponName(w)).join(" or ")}`,
    points: (s) => `no ${tierName(character, s)} points left`,
    "no-gain": () => "doesn't help any goal",
  };
  return (
    <p className="text-xs text-muted">
      {skipped.length > 0 && `Not in this order: ${skipped.map((s) => `${s.skill.name} (${why[s.reason](s.skill)})`).join(", ")}.`}
      {leftovers.length > 0 && ` Left over: ${leftovers.join(" and ")}, since nothing they can buy helps any goal further.`}
    </p>
  );
}
