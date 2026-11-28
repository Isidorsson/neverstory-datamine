// Controls that change many ranks at once: a slider for every skill, and the automatic point planner.
import { useState } from "react";
import { formatNumber } from "../../lib/format";
import type { Build } from "../../lib/skills/build";
import type { Target } from "../../lib/skills/damage";
import type { SkillData } from "../../lib/skills/data";
import { planPoints, type Plan } from "../../lib/skills/planner";
import { goalInfo, type Goal } from "../../lib/skills/value";
import { Button } from "../../ui/primitives";

/** value null means the skills are at different ranks. */
type SliderProps = { label: string; value: number | null; min?: number; max: number; onChange: (rank: number) => void; hint?: string };

export function RankSlider({ label, value, min = 0, max, onChange, hint }: SliderProps) {
  return (
    <div className="flex items-center gap-2.5 rounded-lg border border-line bg-panel/60 px-3 py-1.5" title={hint}>
      <span className="text-xs whitespace-nowrap text-muted">{label}</span>
      {min === 0 && <Button onClick={() => onChange(0)} title="Unlearn every skill">0</Button>}
      <Button onClick={() => onChange(1)}>1</Button>
      <input
        type="range"
        min={min}
        max={max}
        value={value ?? min}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-40 accent-amber-400"
        aria-label={label}
      />
      <Button onClick={() => onChange(max)}>Max</Button>
      <span className="w-16 text-right font-mono text-sm text-accent">{value === null ? "mixed" : `${value}/${max}`}</span>
    </div>
  );
}

type StepperProps = { name: string; rank: number; maxRank: number; onChange: (rank: number) => void };

/** − rank + buttons. Shift-click jumps to 0 or max. */
export function RankStepper({ name, rank, maxRank, onChange }: StepperProps) {
  const step = (delta: number) => (event: React.MouseEvent) => onChange(event.shiftKey ? (delta > 0 ? maxRank : 0) : rank + delta);
  const button = "grid size-5 place-items-center rounded border border-line bg-surface text-[11px] hover:bg-raised disabled:opacity-30";
  return (
    <span className="inline-flex items-center gap-1.5">
      <button type="button" className={button} disabled={rank <= 0} onClick={step(-1)} aria-label={`Lower ${name}`}>−</button>
      <span className="w-9 text-center">{rank}/{maxRank}</span>
      <button type="button" className={button} disabled={rank >= maxRank} onClick={step(1)} aria-label={`Raise ${name}`}>+</button>
    </span>
  );
}

type PlanProps = { data: SkillData; build: Build; target: Target; goal: Goal; onApply: (ranks: Record<string, number>) => void };

/** "I have N points: spend them where they help the goal most." */
export function PlanPoints({ data, build, target, goal, onApply }: PlanProps) {
  const [points, setPoints] = useState(20);
  const [plan, setPlan] = useState<Plan | null>(null);
  const run = () => {
    const result = planPoints(data, build, points, target, goal);
    setPlan(result);
    onApply(result.ranks);
  };
  const totals = plan ? summarize(plan) : [];
  const label = goalInfo(goal).label.toLowerCase();
  return (
    <div className="rounded-lg border border-line bg-panel/60 px-3 py-1.5">
      <div className="flex items-center gap-2">
        <span className="text-xs whitespace-nowrap text-muted">Plan my points</span>
        <input
          type="number"
          min={1}
          max={200}
          value={points}
          onChange={(e) => setPoints(Math.min(200, Math.max(1, Math.round(Number(e.target.value)) || 1)))}
          className="h-7 w-16 rounded-md border border-line bg-surface px-2 text-right font-mono"
          aria-label="Skill points to spend"
        />
        <Button onClick={run} title={`Starts from nothing learned and spends one point at a time on whatever helps ${label} most`}>Plan for {label}</Button>
      </div>
      {plan && (
        <p className="mt-1 max-w-xl text-[11px] text-muted">
          {totals.length ? totals.map(([name, rank]) => `${name} ${rank}`).join(", ") : "Nothing to spend on"}
          {plan.leftover > 0 && <span className="text-amber-300"> · {formatNumber(plan.leftover)} left: nothing else helps {label}</span>}
        </p>
      )}
    </div>
  );
}

function summarize(plan: Plan): [string, number][] {
  const final = new Map<string, number>();
  for (const step of plan.steps) final.set(step.skill.name, step.rank);
  return [...final.entries()].sort((a, b) => b[1] - a[1]);
}
