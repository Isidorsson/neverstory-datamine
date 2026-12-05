// One level of the build order up close: where its points went and what they do, what else was close for its skill
// point, and the build at that level.
import { ATTRIBUTES } from "../../lib/skills/attributes";
import type { Build } from "../../lib/skills/build";
import type { Target } from "../../lib/skills/damage";
import type { Skill, SkillData } from "../../lib/skills/data";
import { runnersUp, skillStepsOf, stateAt, tierName, type BuildOrder } from "../../lib/skills/order";
import type { AttributeStep, PlannedLevel, SkillStep } from "../../lib/skills/planner";
import { nextPointLines, skillKind } from "../../lib/skills/support";
import { GOALS, goalInfo, improvement, type Goal } from "../../lib/skills/value";
import { Badge, buttonClass, cx } from "../../ui/primitives";
import { formatGain, formatValue, GoalDot } from "./goals";
import { SkillIcon } from "./SkillIcon";

/** at: how many columns are applied; the column shown is at - 1. */
type Props = { data: SkillData; build: Build; skills: Skill[]; target: Target; goal: Goal; order: BuildOrder; at: number; onUse: (build: Build) => void };

export function LevelDetail({ data, build, skills, target, goal, order, at, onUse }: Props) {
  const column = order.columns[at - 1];
  if (!column) return null;
  const now = column.level === order.startLevel;
  const picks = skillStepsOf(column.steps);
  const first = picks[0];
  const others = first ? runnersUp(data, build, target, goal, order, at - 1) : [];
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <section className="rounded-lg border border-accent/40 bg-accent/5 p-4">
        <div className="text-[11px] tracking-wide text-muted uppercase">
          Level {column.level} {now && "· your unspent points"} · {at} of {order.columns.length}
        </div>
        {column.steps.length === 0 && <p className="mt-2 text-sm text-muted">Nothing at this level helps any goal yet, so its points carry over.</p>}
        <ul className="mt-2 space-y-3">
          {bySkill(picks).map((steps, i) => (
            <SkillPick key={steps[0]?.skill.id} data={data} steps={steps} goal={goal} tier={tierName(order, steps[0]?.tier ?? "")} first={i === 0} />
          ))}
          <AttributePicks column={column} goal={goal} />
        </ul>
        {first && (
          <>
            <h3 className="mt-4 text-[11px] tracking-wide text-muted uppercase">Also worth it for the skill point</h3>
            {others.length ? (
              <ul className="mt-1 space-y-1 text-sm">
                {others.map((r) => (
                  <li key={r.skill.id} className="flex items-center gap-2" title={`${Math.round((r.gain / first.gain) * 100)}% of what ${first.skill.name} adds`}>
                    <SkillIcon skill={r.skill} size={18} />
                    <span className="flex-1 text-zinc-300">{r.skill.name}</span>
                    <span className="font-mono text-xs text-muted">{formatGain(first.goal, r.gain)}</span>
                    <span className="w-10 text-right font-mono text-[11px] text-subtle">{Math.round((r.gain / first.gain) * 100)}%</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1 text-sm text-muted">Nothing else helps {goalInfo(first.goal).label.toLowerCase()} here.</p>
            )}
          </>
        )}
      </section>
      <BuildAtLevel build={build} skills={skills} goal={goal} order={order} at={at} onUse={onUse} />
    </div>
  );
}

/** A level's skill points grouped per skill, in the order the skills were first picked. */
function bySkill(picks: SkillStep[]): SkillStep[][] {
  const groups = new Map<string, SkillStep[]>();
  for (const step of picks) groups.set(step.skill.id, [...(groups.get(step.skill.id) ?? []), step]);
  return [...groups.values()];
}

/** Every point a level put into one skill: the rank change, what it added per goal, and what the last rank gives. */
function SkillPick({ data, steps, goal, tier, first }: { data: SkillData; steps: SkillStep[]; goal: Goal; tier: string; first: boolean }) {
  const head = steps[0];
  const last = steps.at(-1);
  if (!head || !last) return null;
  const { skill } = head;
  const from = head.rank - 1;
  const gains = GOALS.flatMap((g) => {
    const total = steps.reduce((sum, s) => sum + (s.goal === g.id ? s.gain : 0), 0);
    return total > 0 ? [formatGain(g.id, total)] : [];
  });
  const elsewhere = steps.find((s) => s.goal !== goal);
  const gained = nextPointLines(skill, last.rank - 1, data);
  return (
    <li>
      <div className="flex items-center gap-3">
        <SkillIcon skill={skill} size={first ? 40 : 28} />
        <div>
          <div className="font-semibold text-white">
            {skill.name} <span className="font-mono text-accent">{from} → {last.rank}</span> <Badge>{skillKind(skill)}</Badge>
          </div>
          <div className="font-mono text-sm text-emerald-300">{gains.join(", ")}</div>
        </div>
      </div>
      {elsewhere && (
        <p className="mt-1 text-xs text-sky-300">
          No {tier} skill adds to {goalInfo(goal).label.toLowerCase()} here, so {steps.length === 1 ? "this point goes" : "these points go"} to {goalInfo(elsewhere.goal).label.toLowerCase()}, where {steps.length === 1 ? "it helps" : "they help"} most.
        </p>
      )}
      {from === 0 && <p className="mt-1 text-xs text-sky-300">This learns the skill.</p>}
      {last.rank === skill.maxRank && <p className="mt-1 text-xs text-sky-300">The skill is maxed after this.</p>}
      {gained.length > 0 && (
        <div className="mt-1">
          {steps.length > 1 && <h4 className="text-[10px] tracking-wide text-subtle uppercase">Rank {last.rank} adds</h4>}
          <ul className="space-y-0.5 text-sm text-emerald-300">{gained.map((l) => <li key={l}>{l}</li>)}</ul>
        </div>
      )}
    </li>
  );
}

function AttributePicks({ column, goal }: { column: PlannedLevel; goal: Goal }) {
  return ATTRIBUTES.map((a) => {
    const mine = column.steps.filter((s): s is AttributeStep => s.kind === "attribute" && s.attribute === a.id);
    if (!mine.length) return null;
    const gains = GOALS.flatMap((g) => {
      const total = mine.reduce((sum, s) => sum + (s.goal === g.id ? s.gain : 0), 0);
      return total > 0 ? [formatGain(g.id, total)] : [];
    });
    const elsewhere = mine.some((s) => s.goal !== goal);
    return (
      <li key={a.id}>
        <div className="font-semibold text-white">
          +{mine.length} {a.label} <span className="font-mono text-sm text-muted">({column.after.attributes[a.id]} in all)</span>
        </div>
        <div className="font-mono text-sm text-emerald-300">{gains.join(", ")}</div>
        <p className="text-xs text-muted">Each point: {a.effect}.{elsewhere && ` No attribute adds to ${goalInfo(goal).label.toLowerCase()} here, so these go where they help most.`}</p>
      </li>
    );
  });
}

function BuildAtLevel({ build, skills, goal, order, at, onUse }: Pick<Props, "build" | "skills" | "goal" | "order" | "at" | "onUse">) {
  const column = order.columns[at - 1];
  const state = stateAt(order, at);
  const start = order.totals[0];
  const now = order.totals[at];
  const taken = skills.filter((s) => (state.ranks[s.id] ?? 0) > 0);
  const level = column?.level ?? build.level;
  return (
    <section className="rounded-lg border border-line p-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[11px] tracking-wide text-muted uppercase">Your build at level {level}</h3>
        <button type="button" onClick={() => onUse({ ...build, level, ...state })} className={cx(buttonClass("primary"), "btn-hero")} title="Set the build panel to this level, these ranks and these attributes">
          Use this build
        </button>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        {GOALS.map((g) => {
          const gain = start && now ? improvement(g.id, start[g.id], now[g.id]) : 0;
          return (
            <div key={g.id} className={cx("rounded-md border px-2.5 py-1.5", g.id === goal ? "border-accent/50" : "border-line")} title={g.hint}>
              <div className="flex items-center gap-1.5 text-[11px] text-muted"><GoalDot goal={g.id} />{g.label}</div>
              <div className="font-mono text-zinc-100">{formatValue(g.id, now?.[g.id] ?? 0)} <span className="text-[11px] text-muted">{g.unit}</span></div>
              <div className={cx("font-mono text-[11px]", gain > 0 ? "text-emerald-300" : "text-subtle")}>{gain > 0 ? `${formatGain(g.id, gain)} since level ${order.startLevel}` : "no change"}</div>
            </div>
          );
        })}
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {taken.map((s) => (
          <span key={s.id} className="flex items-center gap-1 rounded-md border border-line bg-surface px-1.5 py-0.5 text-xs">
            <SkillIcon skill={s} size={16} />
            {s.name} <span className="font-mono text-accent">{state.ranks[s.id]}</span>
          </span>
        ))}
        {ATTRIBUTES.filter((a) => state.attributes[a.id] > 0).map((a) => (
          <span key={a.id} className="rounded-md border border-line bg-surface px-1.5 py-0.5 text-xs">
            {a.label} <span className="font-mono text-accent">{state.attributes[a.id]}</span>
          </span>
        ))}
      </div>
    </section>
  );
}
