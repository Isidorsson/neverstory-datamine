// One point of the build order up close: the pick and what it does, what else was close, and the build at that point.
import type { Build } from "../../lib/skills/build";
import type { Target } from "../../lib/skills/damage";
import type { Skill, SkillData } from "../../lib/skills/data";
import { ranksAfter, runnersUp, tierName, type BuildOrder, type Ranks } from "../../lib/skills/order";
import { nextPointLines, skillKind, skillLines } from "../../lib/skills/support";
import { GOALS, goalInfo, improvement, type Goal } from "../../lib/skills/value";
import { Badge, buttonClass, cx } from "../../ui/primitives";
import { formatGain, formatValue, GoalDot } from "./goals";
import { SkillIcon } from "./SkillIcon";

type Props = { data: SkillData; build: Build; skills: Skill[]; target: Target; goal: Goal; order: BuildOrder; point: number; onUse: (ranks: Ranks) => void };

export function PointDetail({ data, build, skills, target, goal, order, point, onUse }: Props) {
  const step = order.steps[point - 1];
  if (!step) return null;
  const others = runnersUp(data, build, target, goal, order, point);
  const forGoal = goalInfo(step.goal).label.toLowerCase();
  const gained = nextPointLines(step.skill, step.rank - 1, data);
  const atRank = skillLines(step.skill, step.rank, data);
  return (
    <div className="grid grid-cols-2 gap-4">
      <section className="rounded-lg border border-accent/40 bg-accent/5 p-4">
        <div className="text-[11px] tracking-wide text-muted uppercase">Point {point} of {order.steps.length}</div>
        <div className="mt-1 flex items-center gap-3">
          <SkillIcon skill={step.skill} size={40} />
          <div>
            <div className="text-lg font-semibold text-white">
              {step.skill.name} <span className="font-mono text-accent">{step.rank - 1} → {step.rank}</span> <Badge>{skillKind(step.skill)}</Badge>
            </div>
            <div className="font-mono text-sm text-emerald-300">{formatGain(step.goal, step.gain)}</div>
          </div>
        </div>
        {step.goal !== goal && (
          <p className="mt-2 text-xs text-sky-300">
            No {tierName(order, step)} skill adds to {goalInfo(goal).label.toLowerCase()} any more, so this {tierName(order, step)} point goes to {forGoal}, where it helps most.
          </p>
        )}
        {step.rank === 1 && <p className="mt-2 text-xs text-sky-300">First point: this learns the skill.</p>}
        {step.rank === step.skill.maxRank && <p className="mt-2 text-xs text-sky-300">Last point: the skill is maxed after this.</p>}
        <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
          {gained.length > 0 && (
            <div>
              <h3 className="text-[11px] tracking-wide text-muted uppercase">This point</h3>
              <ul className="mt-0.5 space-y-0.5 text-emerald-300">{gained.map((l) => <li key={l}>{l}</li>)}</ul>
            </div>
          )}
          <div>
            <h3 className="text-[11px] tracking-wide text-muted uppercase">At rank {step.rank}</h3>
            <ul className="mt-0.5 space-y-0.5 text-zinc-300">{atRank.map((l) => <li key={l}>{l}</li>)}</ul>
          </div>
        </div>
        <h3 className="mt-4 text-[11px] tracking-wide text-muted uppercase">Also worth it here</h3>
        {others.length ? (
          <ul className="mt-1 space-y-1 text-sm">
            {others.map((r) => (
              <li key={r.skill.id} className="flex items-center gap-2" title={`${Math.round((r.gain / step.gain) * 100)}% of what ${step.skill.name} adds`}>
                <SkillIcon skill={r.skill} size={18} />
                <span className="flex-1 text-zinc-300">{r.skill.name}</span>
                <span className="font-mono text-xs text-muted">{formatGain(step.goal, r.gain)}</span>
                <span className="w-10 text-right font-mono text-[11px] text-subtle">{Math.round((r.gain / step.gain) * 100)}%</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-1 text-sm text-muted">Nothing else helps {forGoal} here.</p>
        )}
      </section>
      <BuildAtPoint skills={skills} goal={goal} order={order} point={point} onUse={onUse} />
    </div>
  );
}

function BuildAtPoint({ skills, goal, order, point, onUse }: Pick<Props, "skills" | "goal" | "order" | "point" | "onUse">) {
  const ranks = ranksAfter(order, point);
  const first = order.totals[0];
  const now = order.totals[point];
  const taken = skills.filter((s) => (ranks[s.id] ?? 0) > 0);
  return (
    <section className="rounded-lg border border-line p-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[11px] tracking-wide text-muted uppercase">Your build after {point} points</h3>
        <button type="button" onClick={() => onUse(ranks)} className={cx(buttonClass("primary"), "btn-hero")}>
          Use this build
        </button>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        {GOALS.map((g) => {
          const gain = first && now ? improvement(g.id, first[g.id], now[g.id]) : 0;
          return (
            <div key={g.id} className={cx("rounded-md border px-2.5 py-1.5", g.id === goal ? "border-accent/50" : "border-line")} title={g.hint}>
              <div className="flex items-center gap-1.5 text-[11px] text-muted"><GoalDot goal={g.id} />{g.label}</div>
              <div className="font-mono text-zinc-100">{formatValue(g.id, now?.[g.id] ?? 0)} <span className="text-[11px] text-muted">{g.unit}</span></div>
              <div className={cx("font-mono text-[11px]", gain > 0 ? "text-emerald-300" : "text-subtle")}>{gain > 0 ? formatGain(g.id, gain) : "no change"}</div>
            </div>
          );
        })}
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {taken.map((s) => (
          <span key={s.id} className="flex items-center gap-1 rounded-md border border-line bg-surface px-1.5 py-0.5 text-xs">
            <SkillIcon skill={s} size={16} />
            {s.name} <span className="font-mono text-accent">{ranks[s.id]}</span>
          </span>
        ))}
      </div>
    </section>
  );
}
