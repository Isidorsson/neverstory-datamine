// The planner's main view: pick a goal, get the order to spend the level's skill points in.
import { useMemo, useState } from "react";
import type { Build } from "../../lib/skills/build";
import type { Character } from "../../lib/skills/character";
import type { Target } from "../../lib/skills/damage";
import type { Skill, SkillData } from "../../lib/skills/data";
import { buildOrder, skippedSkills, type BuildOrder, type OrderStart, type SkipReason } from "../../lib/skills/order";
import { skillTier } from "../../lib/skills/points";
import { goalInfo, isGoal, type Goal } from "../../lib/skills/value";
import { usePersistentState } from "../../ui/hooks";
import { cx } from "../../ui/primitives";
import { GoalPicker } from "./goals";
import { OrderGrid } from "./OrderGrid";
import { PointDetail } from "./PointDetail";

const STARTS: { id: OrderStart; label: string; hint: string }[] = [
  { id: "scratch", label: "From scratch", hint: "Plan every point, starting with nothing learned" },
  { id: "current", label: "From my ranks", hint: "Continue from the ranks in the build panel" },
];
const isStart = (v: unknown): v is OrderStart => STARTS.some((s) => s.id === v);

type Props = { data: SkillData; character: Character; skills: Skill[]; target: Target; onChange: (build: Build) => void };

export function BuildOrderView({ data, character, skills, target, onChange }: Props) {
  const { build } = character;
  const [goal, setGoal] = usePersistentState<Goal>("skills.goal", "damage", isGoal);
  const [start, setStart] = usePersistentState<OrderStart>("skills.start", "scratch", isStart);
  const [picked, setPicked] = useState<number | null>(null);
  // Planning runs the damage model hundreds of times; picking a column must not redo it.
  const order = useMemo(() => buildOrder(data, build, target, goal, start), [data, build, target, goal, start]);
  const n = order.steps.length;
  const point = picked !== null && picked <= n ? picked : n;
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
            <button key={s.id} type="button" title={s.hint} onClick={() => choose(setStart)(s.id)} className={cx("rounded-md border px-2 py-1", start === s.id ? "border-accent/60 bg-accent/15 text-accent" : "border-line bg-surface hover:bg-raised")}>
              {s.label}
            </button>
          ))}
        </div>
        <CopyOrder order={order} />
        <Budget order={order} level={build.level} start={start} />
      </div>

      {n === 0 ? (
        <p className="rounded-lg border border-line px-4 py-6 text-center text-sm text-muted">
          {order.budget.every((b) => b.points === 0)
            ? `No skill points ${start === "current" ? "left" : "yet"} at level ${build.level}.`
            : `No point helps ${goalInfo(goal).label.toLowerCase()} ${start === "current" ? "from your current ranks" : "for this build"}.`}
        </p>
      ) : (
        <>
          <OrderGrid order={order} skills={skills} goal={goal} point={point} onPick={setPicked} />
          <PointDetail data={data} build={build} skills={skills} target={target} goal={goal} order={order} point={point} onUse={(ranks) => onChange({ ...build, ranks })} />
        </>
      )}
      <Skipped data={data} character={character} order={order} goal={goal} />
    </div>
  );
}

/** "Level 15 gives 8 Adventurer and 6 Warrior points": what the order spends, one point per level from level 2. */
function Budget({ order, level, start }: { order: BuildOrder; level: number; start: OrderStart }) {
  const parts = order.budget.map((b) => `${b.points} ${b.tier.name}`);
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}` : (parts[0] ?? "no");
  return (
    <p className="w-full text-xs text-muted" title="One skill point per level from level 2. Levels 2 to 9 go to Adventurer skills, later levels to your job's skills; each pool is spent only on its own skills.">
      {start === "scratch" ? `Level ${level} gives ${list} points.` : `${list} points left at level ${level}.`}
    </p>
  );
}

function tierName(character: Character, skill: Skill): string {
  const key = skillTier(character, skill);
  return character.lineage.find((t) => t.entity.key === key)?.name ?? "skill";
}

function CopyOrder({ order }: { order: BuildOrder }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(order.steps.map((s, i) => `${i + 1}. ${s.skill.name} → rank ${s.rank}`).join("\n"));
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch (error) {
      console.warn("Clipboard unavailable", error);
    }
  };
  return (
    <button type="button" onClick={() => void copy()} disabled={!order.steps.length} className="ml-auto rounded-md border border-line px-2 py-1 text-muted hover:bg-raised hover:text-zinc-100 disabled:opacity-40">
      {copied ? "Copied" : "Copy order as text"}
    </button>
  );
}

function Skipped({ data, character, order, goal }: { data: SkillData; character: Character; order: BuildOrder; goal: Goal }) {
  const skipped = skippedSkills(data, character, order);
  const leftovers = order.budget.flatMap((b) => {
    const left = order.left[b.tier.entity.key] ?? 0;
    return left > 0 ? [`${left} ${b.tier.name} point${left === 1 ? "" : "s"}`] : [];
  });
  if (!skipped.length && !leftovers.length) return null;
  const why: Record<SkipReason, (s: Skill) => string> = {
    level: (s) => `unlocks at level ${s.requiredLevel}`,
    weapon: (s) => `needs ${s.weapons.map((w) => data.weaponName(w)).join(" or ")}`,
    points: (s) => `no ${tierName(character, s)} points left`,
    "no-gain": () => `doesn't help ${goalInfo(goal).label.toLowerCase()}`,
  };
  return (
    <p className="text-xs text-muted">
      {skipped.length > 0 && `Not in this order: ${skipped.map((s) => `${s.skill.name} (${why[s.reason](s.skill)})`).join(", ")}.`}
      {leftovers.length > 0 && ` Left over: ${leftovers.join(" and ")}, since no skill of that tier helps ${goalInfo(goal).label.toLowerCase()} any further.`}
    </p>
  );
}
