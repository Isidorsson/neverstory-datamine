// The build order grid: levels across, skills and attributes down. Bars on top show what each level's points add;
// the lines below show how all four goals move as you level. Every column is clickable and picks that level. Points
// that go to another goal, once the planned one has no use for them, are drawn in that goal's color.
import { ATTRIBUTES, type Attribute } from "../../lib/skills/attributes";
import type { Skill } from "../../lib/skills/data";
import { orderSteps, skillStepsOf, stateAt, type BuildOrder } from "../../lib/skills/order";
import type { PlannedLevel, PlanStep } from "../../lib/skills/planner";
import { GOALS, goalInfo, type Goal } from "../../lib/skills/value";
import { cx } from "../../ui/primitives";
import { formatGain, formatValue, GOAL_COLOR, GoalDot } from "./goals";
import { SkillIcon } from "./SkillIcon";

const CELL = 28;
const LABEL_WIDTH = "min(15rem, 45vw)";
const BAR_HEIGHT = 34;
const LINE_HEIGHT = 38;
/** Learning a skill can dwarf every later level; the bar scale tops out at this many times the runner-up. */
const BAR_CAP = 1.5;
/** Points for another goal are in other units, so their bar is a short marker rather than to scale. */
const OTHER_GOAL_BAR = 6;

/** at: how many columns are applied, 1-based like the level list; the picked column is at - 1. */
type Props = { order: BuildOrder; skills: Skill[]; goal: Goal; at: number; onPick: (at: number) => void };

export function OrderGrid({ order, skills, goal, at, onPick }: Props) {
  const width = order.columns.length * CELL;
  const steps = orderSteps(order);
  const rows = skills.filter((s) => skillStepsOf(steps).some((p) => p.skill.id === s.id));
  const attributes = ATTRIBUTES.filter((a) => steps.some((s) => s.kind === "attribute" && s.attribute === a.id));
  const state = stateAt(order, at);
  const level = order.columns[at - 1]?.level ?? order.startLevel;
  return (
    <div className="overflow-x-auto rounded-lg border border-line">
      <div className="inline-grid min-w-full" style={{ gridTemplateColumns: `${LABEL_WIDTH} ${width}px` }}>
        <div className="sticky-name px-3 pt-2 text-[11px] leading-tight text-muted">
          What each level adds
          <br />
          <span className="text-subtle">taller is better · lines below: up is better</span>
        </div>
        <GainBars order={order} goal={goal} at={at} onPick={onPick} />

        <div className="sticky-name-head border-y border-line px-3 py-1 text-[11px] text-muted uppercase">Level</div>
        <div className="flex border-y border-line bg-panel">
          {order.columns.map((column, i) => (
            <button
              key={column.level}
              type="button"
              onClick={() => onPick(i + 1)}
              style={{ width: CELL }}
              title={column.level === order.startLevel ? `Level ${column.level}: the points you have unspent now` : `Level ${column.level}`}
              className={cx("py-1 text-center font-mono text-[10px]", at === i + 1 ? "bg-accent/20 text-accent" : "text-muted hover:text-zinc-100", column.level === order.startLevel && "underline decoration-dotted")}
            >
              {column.level}
            </button>
          ))}
        </div>

        {rows.map((s) => (
          <Row key={s.id} order={order} at={at} onPick={onPick} label={<SkillLabel skill={s} rank={state.ranks[s.id] ?? 0} level={level} total={totalsFor(steps, (p) => p.kind === "skill" && p.skill.id === s.id)} goal={goal} />} cell={(column) => skillCell(column, s)} />
        ))}
        {attributes.map((a) => (
          <Row key={a.id} order={order} at={at} onPick={onPick} label={<AttributeLabel label={a.label} effect={a.effect} points={state.attributes[a.id]} level={level} total={totalsFor(steps, (p) => p.kind === "attribute" && p.attribute === a.id)} goal={goal} />} cell={(column) => attributeCell(column, a.id, a.label)} />
        ))}

        {GOALS.map((g) => (
          <GoalLine key={g.id} goal={g.id} planned={g.id === goal} order={order} at={at} width={width} />
        ))}
      </div>
    </div>
  );
}

/** What a row's points added over the whole order, per goal: "+12 dmg/s, +40 effective HP". */
function totalsFor(steps: PlanStep[], matches: (step: PlanStep) => boolean): string[] {
  return GOALS.flatMap((g) => {
    const total = steps.reduce((sum, p) => sum + (matches(p) && p.goal === g.id ? p.gain : 0), 0);
    return total > 0 ? [formatGain(g.id, total)] : [];
  });
}

function GainBars({ order, goal, at, onPick }: Omit<Props, "skills">) {
  const plannedGain = (c: PlannedLevel) => c.steps.reduce((sum, s) => sum + (s.goal === goal ? s.gain : 0), 0);
  const sorted = order.columns.map(plannedGain).sort((a, b) => b - a);
  const top = Math.min(sorted[0] ?? 1, (sorted[1] || sorted[0] || 1) * BAR_CAP) || 1;
  return (
    <svg width={order.columns.length * CELL} height={BAR_HEIGHT + 10} className="block">
      {order.columns.map((column, i) => {
        const gain = plannedGain(column);
        const other = column.steps.find((s) => s.goal !== goal);
        if (gain <= 0 && !other) return null;
        const color = GOAL_COLOR[gain > 0 ? goal : (other?.goal ?? goal)];
        const h = gain > 0 ? Math.max(2, (Math.min(gain, top) / top) * BAR_HEIGHT) : OTHER_GOAL_BAR;
        const x = i * CELL;
        const why = gain > 0 ? formatGain(goal, gain) : `nothing left for ${goalInfo(goal).label.toLowerCase()}, so for ${goalInfo(other?.goal ?? goal).label.toLowerCase()}`;
        return (
          <g key={column.level} opacity={i + 1 <= at ? 1 : 0.3} className="cursor-pointer" onClick={() => onPick(i + 1)}>
            <title>{`Level ${column.level}: ${why}`}</title>
            <rect x={x} y={0} width={CELL} height={BAR_HEIGHT + 10} fill="transparent" />
            <rect x={x + 5} y={BAR_HEIGHT + 6 - h} width={CELL - 10} height={h} rx={2} fill={color} />
            {gain > top && <path d={`M${x + 4} 14 l${CELL - 8} -4 M${x + 4} 18 l${CELL - 8} -4`} stroke="var(--color-surface)" strokeWidth={2} />}
          </g>
        );
      })}
    </svg>
  );
}

type Cell = { value: number; goal: Goal; round: boolean; ring: boolean; title: string } | null;

function skillCell(column: PlannedLevel, skill: Skill): Cell {
  const mine = skillStepsOf(column.steps).filter((s) => s.skill.id === skill.id);
  const last = mine.at(-1);
  if (!last) return null;
  const note = last.rank === skill.maxRank ? " (maxed)" : mine[0]?.rank === 1 ? " (learns it)" : "";
  return { value: last.rank, goal: last.goal, round: mine[0]?.rank === 1, ring: last.rank === skill.maxRank, title: `Level ${column.level}: ${skill.name} to rank ${last.rank}, for ${goalInfo(last.goal).label.toLowerCase()}${note}` };
}

function attributeCell(column: PlannedLevel, attribute: Attribute, label: string): Cell {
  const mine = column.steps.filter((s) => s.kind === "attribute" && s.attribute === attribute);
  const first = mine[0];
  if (!first) return null;
  const total = column.after.attributes[attribute];
  return { value: total, goal: first.goal, round: false, ring: false, title: `Level ${column.level}: +${mine.length} ${label} (${total} in all), for ${goalInfo(first.goal).label.toLowerCase()}` };
}

type RowProps = { order: BuildOrder; at: number; onPick: (at: number) => void; label: React.ReactNode; cell: (column: PlannedLevel) => Cell };

function Row({ order, at, onPick, label, cell }: RowProps) {
  return (
    <div className="contents">
      <div className="sticky-name flex items-center gap-2 border-b border-line/50 px-3 py-1">{label}</div>
      <div className="flex border-b border-line/50">
        {order.columns.map((column, i) => {
          const c = cell(column);
          return (
            <button key={column.level} type="button" onClick={() => onPick(i + 1)} style={{ width: CELL }} className={cx("grid place-items-center", i + 1 > at && "opacity-25", at === i + 1 && "bg-accent/10")}>
              {c && (
                <span
                  className={cx("grid h-[19px] min-w-[19px] place-items-center px-0.5 font-mono text-[10px] font-semibold text-black", c.round ? "rounded-full" : "rounded", c.ring && "ring-2 ring-white")}
                  style={{ background: GOAL_COLOR[c.goal] }}
                  title={c.title}
                >
                  {c.value}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

type LabelProps = { level: number; total: string[]; goal: Goal };

function SkillLabel({ skill, rank, level, total, goal }: LabelProps & { skill: Skill; rank: number }) {
  return (
    <>
      <SkillIcon skill={skill} size={20} dim={rank === 0} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm text-zinc-100">{skill.name}</span>
        <span className="block truncate text-[10px] text-muted">rank {rank}/{skill.maxRank} at level {level} · {total.join(", ") || formatGain(goal, 0)} in all</span>
      </span>
    </>
  );
}

function AttributeLabel({ label, effect, points, level, total, goal }: LabelProps & { label: string; effect: string; points: number }) {
  return (
    <span className="min-w-0 flex-1 pl-7" title={`Each point: ${effect}`}>
      <span className="block truncate text-sm text-zinc-100">{label}</span>
      <span className="block truncate text-[10px] text-muted">{points} points at level {level} · {total.join(", ") || formatGain(goal, 0)} in all</span>
    </span>
  );
}

type LineProps = { goal: Goal; planned: boolean; order: BuildOrder; at: number; width: number };

function GoalLine({ goal, planned, order, at, width }: LineProps) {
  const info = goalInfo(goal);
  const values = order.totals.map((t) => t[goal]);
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const flat = hi - lo < 1e-6;
  // Up always means better, so recovery (fewer seconds is better) is drawn flipped.
  const better = (v: number) => (info.lowerIsBetter ? (hi - v) / (hi - lo) : (v - lo) / (hi - lo));
  const y = (v: number) => (flat ? LINE_HEIGHT / 2 : LINE_HEIGHT - 6 - better(v) * (LINE_HEIGHT - 12));
  const x = (k: number) => (k === 0 ? 0 : (k - 1) * CELL + CELL / 2);
  const marker = x(at);
  return (
    <div className="contents">
      <div className="sticky-name border-t border-line/50 px-3 py-1.5 text-[11px]">
        <span className="flex items-center gap-1.5 text-zinc-200">
          <GoalDot goal={goal} />
          {info.label}
          {planned && <span className="text-accent">· planning for</span>}
        </span>
        <span className="font-mono text-muted">{flat ? "no change" : `${formatValue(goal, values[0] ?? 0)} → ${formatValue(goal, values[at] ?? 0)} ${info.unit}`}</span>
      </div>
      <svg width={width} height={LINE_HEIGHT} className="block border-t border-line/50">
        <polyline fill="none" stroke={GOAL_COLOR[goal]} strokeWidth={2} opacity={flat ? 0.35 : 1} points={values.map((v, k) => `${x(k)},${y(v)}`).join(" ")} />
        <line x1={marker} x2={marker} y1={0} y2={LINE_HEIGHT} stroke="currentColor" className="text-accent/70" strokeDasharray="3 3" />
      </svg>
    </div>
  );
}
