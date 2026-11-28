// The planner's four goals on screen: their colors, the goal picker, and how their values are written.
import { formatNumber } from "../../lib/format";
import { GOALS, goalInfo, type Goal } from "../../lib/skills/value";
import { cx } from "../../ui/primitives";

/** Dark categorical palette, validated against the panel surface; assigned in GOALS order. */
export const GOAL_COLOR: Record<Goal, string> = { damage: "#3987e5", survival: "#d95926", mana: "#199e70", recovery: "#c98500" };

export function GoalDot({ goal, size = 2 }: { goal: Goal; size?: 2 | 3 }) {
  return <span className={cx("shrink-0 rounded-full", size === 2 ? "size-2" : "size-3")} style={{ background: GOAL_COLOR[goal] }} aria-hidden />;
}

export function GoalPicker({ goal, onPick }: { goal: Goal; onPick: (goal: Goal) => void }) {
  return (
    <div className="flex gap-1" role="group" aria-label="Plan for">
      {GOALS.map((g) => (
        <button
          key={g.id}
          type="button"
          title={g.hint}
          onClick={() => onPick(g.id)}
          className={cx("flex items-center gap-1.5 rounded-md border px-2.5 py-1", goal === g.id ? "border-accent/60 bg-accent/15 text-accent" : "border-line bg-surface hover:bg-raised")}
        >
          <GoalDot goal={g.id} />
          {g.label}
        </button>
      ))}
    </div>
  );
}

export function formatValue(goal: Goal, value: number): string {
  if (!Number.isFinite(value)) return "∞";
  const factor = 10 ** goalInfo(goal).digits;
  return formatNumber(Math.round(value * factor) / factor);
}

/** A goal-aware change: "+12.3 dmg/s", or "−5 s" for recovery, where less is better. */
export function formatGain(goal: Goal, gain: number): string {
  if (gain === 0) return "0";
  const { unit, lowerIsBetter } = goalInfo(goal);
  const sign = (gain > 0) !== lowerIsBetter ? "+" : "−";
  return `${sign}${formatValue(goal, Math.abs(gain))} ${unit}`;
}
