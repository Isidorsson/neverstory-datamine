// The planner's main view: pick a goal and a number of points, get the order to spend them in.
import { useMemo, useState } from "react";
import type { Build } from "../../lib/skills/build";
import type { Character } from "../../lib/skills/character";
import type { Target } from "../../lib/skills/damage";
import type { Skill, SkillData } from "../../lib/skills/data";
import { buildOrder, skippedSkills, type BuildOrder, type OrderStart, type SkipReason } from "../../lib/skills/order";
import { goalInfo, isGoal, type Goal } from "../../lib/skills/value";
import { usePersistentState } from "../../ui/hooks";
import { cx } from "../../ui/primitives";
import { GoalPicker } from "./goals";
import { OrderGrid } from "./OrderGrid";
import { PointDetail } from "./PointDetail";

const MAX_POINTS = 120;
const DEFAULT_POINTS = 30;
const STARTS: { id: OrderStart; label: string; hint: string }[] = [
  { id: "scratch", label: "From scratch", hint: "Plan every point, starting with nothing learned" },
  { id: "current", label: "From my ranks", hint: "Continue from the ranks in the build panel" },
];
const isPoints = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= MAX_POINTS;
const isStart = (v: unknown): v is OrderStart => STARTS.some((s) => s.id === v);

type Props = { data: SkillData; character: Character; skills: Skill[]; target: Target; onChange: (build: Build) => void };

export function BuildOrderView({ data, character, skills, target, onChange }: Props) {
  const { build } = character;
  const [goal, setGoal] = usePersistentState<Goal>("skills.goal", "damage", isGoal);
  const [points, setPoints] = usePersistentState("skills.points", DEFAULT_POINTS, isPoints);
  const [start, setStart] = usePersistentState<OrderStart>("skills.start", "scratch", isStart);
  const [picked, setPicked] = useState<number | null>(null);
  // Planning runs the damage model hundreds of times; picking a column must not redo it.
  const order = useMemo(() => buildOrder(data, build, target, goal, points, start), [data, build, target, goal, points, start]);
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
        <label className="flex items-center gap-2 text-muted">
          Plan
          <input
            type="number"
            min={1}
            max={MAX_POINTS}
            value={points}
            onChange={(e) => choose(setPoints)(Math.max(1, Math.min(MAX_POINTS, Math.round(Number(e.target.value)) || 1)))}
            className="h-7 w-16 rounded-md border border-line bg-surface px-2 text-right font-mono text-zinc-100"
            aria-label="Points to plan"
          />
          points
        </label>
        <div className="flex gap-1" role="group" aria-label="Start from">
          {STARTS.map((s) => (
            <button key={s.id} type="button" title={s.hint} onClick={() => choose(setStart)(s.id)} className={cx("rounded-md border px-2 py-1", start === s.id ? "border-accent/60 bg-accent/15 text-accent" : "border-line bg-surface hover:bg-raised")}>
              {s.label}
            </button>
          ))}
        </div>
        <CopyOrder order={order} />
      </div>

      {n === 0 ? (
        <p className="rounded-lg border border-line px-4 py-6 text-center text-sm text-muted">
          No point helps {goalInfo(goal).label.toLowerCase()} {start === "current" ? "from your current ranks" : "for this build"}.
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
  if (!skipped.length && !order.leftover) return null;
  const why: Record<SkipReason, (s: Skill) => string> = {
    level: (s) => `unlocks at level ${s.requiredLevel}`,
    weapon: (s) => `needs ${s.weapons.map((w) => data.weaponName(w)).join(" or ")}`,
    "no-gain": () => `doesn't help ${goalInfo(goal).label.toLowerCase()}`,
  };
  return (
    <p className="text-xs text-muted">
      {skipped.length > 0 && `Not in this order: ${skipped.map((s) => `${s.skill.name} (${why[s.reason](s.skill)})`).join(", ")}.`}
      {order.leftover > 0 && ` After point ${order.steps.length} nothing else helps, so the last ${order.leftover} points are left over.`}
    </p>
  );
}
