// The build order grid: points across, skills down. Bars on top show what each point adds; the lines below show
// how all four goals move along the order. Every column is clickable and picks that point. Points that go to
// another goal, once the planned one has no use for them, are drawn in that goal's color.
import type { Skill } from "../../lib/skills/data";
import { ranksAfter, type BuildOrder } from "../../lib/skills/order";
import { GOALS, goalInfo, type Goal } from "../../lib/skills/value";
import { cx } from "../../ui/primitives";
import { formatGain, formatValue, GOAL_COLOR, GoalDot } from "./goals";
import { SkillIcon } from "./SkillIcon";

const CELL = 24;
const LABEL_WIDTH = "min(15rem, 45vw)";
const BAR_HEIGHT = 34;
const LINE_HEIGHT = 38;
/** Learning a skill can dwarf every later point; the bar scale tops out at this many times the runner-up. */
const BAR_CAP = 1.5;
/** A point for another goal is in other units, so its bar is a short marker rather than to scale. */
const OTHER_GOAL_BAR = 6;

type Props = { order: BuildOrder; skills: Skill[]; goal: Goal; point: number; onPick: (point: number) => void };

export function OrderGrid({ order, skills, goal, point, onPick }: Props) {
  const width = order.steps.length * CELL;
  const rows = skills.filter((s) => order.steps.some((p) => p.skill.id === s.id));
  const atPoint = ranksAfter(order, point);
  return (
    <div className="overflow-x-auto rounded-lg border border-line">
      <div className="inline-grid min-w-full" style={{ gridTemplateColumns: `${LABEL_WIDTH} ${width}px` }}>
        <div className="sticky-name px-3 pt-2 text-[11px] leading-tight text-muted">
          What each point adds
          <br />
          <span className="text-subtle">taller is better · lines below: up is better</span>
        </div>
        <GainBars order={order} goal={goal} point={point} onPick={onPick} />

        <div className="sticky-name-head border-y border-line px-3 py-1 text-[11px] text-muted uppercase">Point</div>
        <div className="flex border-y border-line bg-panel">
          {order.steps.map((_, i) => (
            <button key={i} type="button" onClick={() => onPick(i + 1)} style={{ width: CELL }} className={cx("py-1 text-center font-mono text-[10px]", point === i + 1 ? "bg-accent/20 text-accent" : "text-muted hover:text-zinc-100")}>
              {i + 1}
            </button>
          ))}
        </div>

        {rows.map((s) => (
          <SkillRow key={s.id} skill={s} order={order} goal={goal} point={point} rank={atPoint[s.id] ?? 0} onPick={onPick} />
        ))}

        {GOALS.map((g) => (
          <GoalLine key={g.id} goal={g.id} planned={g.id === goal} order={order} point={point} width={width} />
        ))}
      </div>
    </div>
  );
}

function GainBars({ order, goal, point, onPick }: Omit<Props, "skills">) {
  const sorted = order.steps.filter((s) => s.goal === goal).map((s) => s.gain).sort((a, b) => b - a);
  const top = Math.min(sorted[0] ?? 1, (sorted[1] ?? sorted[0] ?? 1) * BAR_CAP) || 1;
  return (
    <svg width={order.steps.length * CELL} height={BAR_HEIGHT + 10} className="block">
      {order.steps.map((s, i) => {
        const planned = s.goal === goal;
        const h = planned ? Math.max(2, (Math.min(s.gain, top) / top) * BAR_HEIGHT) : OTHER_GOAL_BAR;
        const x = i * CELL;
        const why = planned ? "" : ` (nothing left for ${goalInfo(goal).label.toLowerCase()})`;
        return (
          <g key={i} opacity={i + 1 <= point ? 1 : 0.3} className="cursor-pointer" onClick={() => onPick(i + 1)}>
            <title>{`Point ${i + 1}: ${s.skill.name} to rank ${s.rank}, ${formatGain(s.goal, s.gain)}${why}`}</title>
            <rect x={x} y={0} width={CELL} height={BAR_HEIGHT + 10} fill="transparent" />
            <rect x={x + 4} y={BAR_HEIGHT + 6 - h} width={CELL - 8} height={h} rx={2} fill={GOAL_COLOR[s.goal]} />
            {planned && s.gain > top && <path d={`M${x + 3} 14 l${CELL - 6} -4 M${x + 3} 18 l${CELL - 6} -4`} stroke="var(--color-surface)" strokeWidth={2} />}
          </g>
        );
      })}
    </svg>
  );
}

type RowProps = { skill: Skill; order: BuildOrder; goal: Goal; point: number; rank: number; onPick: (point: number) => void };

function SkillRow({ skill, order, goal, point, rank, onPick }: RowProps) {
  const totals = GOALS.flatMap((g) => {
    const total = order.steps.reduce((sum, p) => sum + (p.skill.id === skill.id && p.goal === g.id ? p.gain : 0), 0);
    return total > 0 ? [formatGain(g.id, total)] : [];
  });
  return (
    <div className="contents">
      <div className="sticky-name flex items-center gap-2 border-b border-line/50 px-3 py-1">
        <SkillIcon skill={skill} size={20} dim={rank === 0} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm text-zinc-100">{skill.name}</span>
          <span className="block truncate text-[10px] text-muted">rank {rank}/{skill.maxRank} at point {point} · {totals.join(", ") || formatGain(goal, 0)} in all</span>
        </span>
      </div>
      <div className="flex border-b border-line/50">
        {order.steps.map((step, i) => (
          <button key={i} type="button" onClick={() => onPick(i + 1)} style={{ width: CELL }} className={cx("grid place-items-center", i + 1 > point && "opacity-25", point === i + 1 && "bg-accent/10")}>
            {step.skill.id === skill.id && <RankCell rank={step.rank} maxRank={skill.maxRank} goal={step.goal} title={`Point ${i + 1}: ${skill.name} to rank ${step.rank}, for ${goalInfo(step.goal).label.toLowerCase()}`} />}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Round: the point learns the skill. White ring: the point maxes it. */
function RankCell({ rank, maxRank, goal, title }: { rank: number; maxRank: number; goal: Goal; title: string }) {
  const note = rank === 1 ? " (learns it)" : rank === maxRank ? " (maxed)" : "";
  return (
    <span
      className={cx("grid size-[19px] place-items-center font-mono text-[10px] font-semibold text-black", rank === 1 ? "rounded-full" : "rounded", rank === maxRank && "ring-2 ring-white")}
      style={{ background: GOAL_COLOR[goal] }}
      title={title + note}
    >
      {rank}
    </span>
  );
}

type LineProps = { goal: Goal; planned: boolean; order: BuildOrder; point: number; width: number };

function GoalLine({ goal, planned, order, point, width }: LineProps) {
  const info = GOALS.find((g) => g.id === goal);
  const values = order.totals.map((t) => t[goal]);
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const flat = hi - lo < 1e-6;
  // Up always means better, so recovery (fewer seconds is better) is drawn flipped.
  const better = (v: number) => (info?.lowerIsBetter ? (hi - v) / (hi - lo) : (v - lo) / (hi - lo));
  const y = (v: number) => (flat ? LINE_HEIGHT / 2 : LINE_HEIGHT - 6 - better(v) * (LINE_HEIGHT - 12));
  const x = (k: number) => (k === 0 ? 0 : (k - 1) * CELL + CELL / 2);
  const marker = x(point);
  return (
    <div className="contents">
      <div className="sticky-name border-t border-line/50 px-3 py-1.5 text-[11px]">
        <span className="flex items-center gap-1.5 text-zinc-200">
          <GoalDot goal={goal} />
          {info?.label}
          {planned && <span className="text-accent">· planning for</span>}
        </span>
        <span className="font-mono text-muted">{flat ? "no change" : `${formatValue(goal, values[0] ?? 0)} → ${formatValue(goal, values[point] ?? 0)} ${info?.unit}`}</span>
      </div>
      <svg width={width} height={LINE_HEIGHT} className="block border-t border-line/50">
        <polyline fill="none" stroke={GOAL_COLOR[goal]} strokeWidth={2} opacity={flat ? 0.35 : 1} points={values.map((v, k) => `${x(k)},${y(v)}`).join(" ")} />
        <line x1={marker} x2={marker} y1={0} y2={LINE_HEIGHT} stroke="currentColor" className="text-accent/70" strokeDasharray="3 3" />
      </svg>
    </div>
  );
}
