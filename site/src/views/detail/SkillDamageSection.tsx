// An attack skill's page: its damage at the rank and crowd you pick, where it places among the other attack skills, and every rank against 1 to 8 enemies.
import { useState } from "react";
import { MAX_TARGETS, serializeBuild, type GearMode } from "../../lib/skills/build";
import { compareAttacks, damageByRank, placeOf, standings, valueAt, type AttackLine, type CompareSettings, type Metric } from "../../lib/skills/compare";
import { isAttack, targetCap, targetFromRecord } from "../../lib/skills/damage";
import { loadSkillData, type Skill, type SkillData } from "../../lib/skills/data";
import { BELT_SKILL_TARGETS } from "../../lib/skills/formulas";
import { skillBuild, type EnemyCountRow } from "../../lib/skills/skillDamage";
import type { Entity } from "../../lib/model";
import { useApp } from "../../ui/context";
import { Button, cx, Section } from "../../ui/primitives";
import { Toggle } from "../skills/BuildPanel";
import { clampInt, classColors, colorOf, fmtDamage, hatched } from "../../lib/skills/display";
import { INPUT, TargetSelect } from "../skills/damageParts";
import { RankGrid } from "./RankGrid";

type Options = { level: number; rank: number; gear: GearMode; belt: boolean; target: string | null; rankPower: boolean; enemies: number };

const GEAR_MODES: [GearMode, string][] = [["best", "Best"], ["none", "None"]];
const METRICS: [Metric, string][] = [["perSecond", "Per second"], ["perCast", "Per cast"]];

export function SkillDamageSection({ entity }: { entity: Entity }) {
  const { snapshot } = useApp();
  const data = loadSkillData(snapshot);
  const skill = data.skills.find((s) => s.entity.key === entity.key);
  if (!skill || !isAttack(skill)) return null;
  return <SkillDamage key={entity.key} data={data} skill={skill} />;
}

function SkillDamage({ data, skill }: { data: SkillData; skill: Skill }) {
  const { snapshot, href } = useApp();
  const [options, setOptions] = useState<Options>(() => ({
    level: Math.max(1, skill.requiredLevel),
    rank: 1,
    gear: "best",
    belt: true,
    target: null,
    rankPower: true,
    enemies: Math.min(MAX_TARGETS, targetCap(skill, BELT_SKILL_TARGETS)),
  }));
  const [metric, setMetric] = useState<Metric>("perSecond");
  const set = (patch: Partial<Options>) => setOptions({ ...options, ...patch });
  const settings: CompareSettings = { level: options.level, gear: options.gear, belt: options.belt, target: options.target, rankPower: options.rankPower };
  const target = targetFromRecord(options.target ? snapshot.byKey.get(options.target)?.record : undefined);
  const sameRank = Object.fromEntries(data.skills.map((s) => [s.id, Math.min(options.rank, s.maxRank)]));
  const lines = compareAttacks(data, settings, sameRank, target);
  const line = lines.find((l) => l.skill.id === skill.id);
  const build = skillBuild(data, skill, options);
  if (!line || !build) return null;
  const grid = damageByRank(data, skill, settings, target);
  const color = colorOf(classColors(lines), line.className);
  const plannerLink = href({ view: "skills", build: serializeBuild({ ...build, rankPower: options.rankPower, targets: options.enemies }) });

  return (
    <Section title="Damage" actions={<a href={plannerLink} className="text-xs text-sky-300 hover:underline">Open in planner</a>}>
      <Controls skill={skill} maxLevel={data.maxLevel} options={options} onChange={set} />
      <Headline line={line} lines={lines} enemies={options.enemies} metric={metric} />
      <EnemyBars line={line} scale={valueAt(line, MAX_TARGETS, "perSecond") || 1} color={color} enemies={options.enemies} onPick={(enemies) => set({ enemies })} />

      <div className="mt-4 flex items-center justify-between gap-2">
        <span className="text-[11px] text-muted">Every rank by enemies in reach. Hatched: past the target cap.</span>
        <div className="flex gap-1" role="group" aria-label="Measure">
          {METRICS.map(([key, label]) => (
            <Button key={key} active={metric === key} onClick={() => setMetric(key)}>{label}</Button>
          ))}
        </div>
      </div>
      <div className="mt-1.5">
        <RankGrid grid={grid} cap={line.cap} metric={metric} rank={options.rank} enemies={options.enemies} onPick={(rank, enemies) => set({ rank, enemies })} />
      </div>

      <Comparisons line={line} lines={lines} next={grid[options.rank]?.rows[options.enemies - 1] ?? null} enemies={options.enemies} metric={metric} rankPower={options.rankPower} />
      <p className="mt-2 text-xs text-zinc-300">{facts(line).join(" · ")}</p>
      <p className="mt-2 text-[11px] text-muted">
        Expected damage after power, crit and the target's defense, cast on every cooldown. Mana and cast time are not counted. Placings compare every attack skill at the same
        rank and level. Online, the server has the final say.
      </p>
    </Section>
  );
}

function Headline({ line, lines, enemies, metric }: { line: AttackLine; lines: AttackLine[]; enemies: number; metric: Metric }) {
  const { place, of } = placeOf(lines, line.skill.id, enemies, metric);
  const noun = enemies === 1 ? "enemy" : "enemies";
  return (
    <div className="mt-4 flex items-end justify-between gap-3">
      <div>
        <div className="font-mono text-3xl leading-none font-bold text-zinc-100">
          {fmtDamage(valueAt(line, enemies, "perSecond"), true)}
          <span className="font-sans text-sm font-semibold text-muted"> per second</span>
        </div>
        <div className="mt-1 text-xs text-muted">
          rank {line.rank} against {enemies} {noun} · {fmtDamage(valueAt(line, enemies, "perCast"), false)} per cast
        </div>
      </div>
      <div className="text-right">
        <span className="inline-block rounded-full border border-frame-cta bg-raised px-2.5 py-0.5 text-xs font-bold text-zinc-100">
          #{place} of {of} attack skills
        </span>
        <div className="mt-1 text-[11px] text-muted">{metric === "perSecond" ? "per second" : "per cast"}, at {enemies} {noun}</div>
      </div>
    </div>
  );
}

type BarsProps = { line: AttackLine; scale: number; color: string; enemies: number; onPick: (enemies: number) => void };

function EnemyBars({ line, scale, color, enemies, onPick }: BarsProps) {
  return (
    <div className="mt-4">
      <div className="mb-1 text-[11px] text-muted">Per second by enemies in reach at rank {line.rank}</div>
      <div className="flex h-24 items-end gap-1.5 border-b border-frame">
        {line.rows.map((row) => {
          const past = row.enemies > line.cap;
          const v = row.perSecond ?? 0;
          const label = `${row.enemies} ${row.enemies === 1 ? "enemy" : "enemies"}: ${fmtDamage(v, true)} per second${past ? ", past the cap" : ""}`;
          return (
            <button
              key={row.enemies}
              type="button"
              onClick={() => onPick(row.enemies)}
              title={label}
              aria-label={label}
              aria-pressed={row.enemies === enemies}
              className={cx("flex h-full flex-1 items-end rounded-t", row.enemies === enemies && "ring-2 ring-zinc-100")}
            >
              <span className="block w-full rounded-t" style={{ height: `${(v / scale) * 100}%`, background: past ? hatched(color) : color }} />
            </button>
          );
        })}
      </div>
      <div className="mt-1 flex gap-1.5 text-center text-[11px]">
        {line.rows.map((row) => (
          <span key={row.enemies} className={cx("flex-1", row.enemies === line.cap ? "font-bold text-zinc-100" : "text-muted")}>
            {row.enemies}
            {row.enemies === line.cap && " cap"}
          </span>
        ))}
      </div>
    </div>
  );
}

type ComparisonProps = { line: AttackLine; lines: AttackLine[]; next: EnemyCountRow | null; enemies: number; metric: Metric; rankPower: boolean };

function Comparisons({ line, lines, next, enemies, metric, rankPower }: ComparisonProps) {
  const perSecond = metric === "perSecond";
  const unit = perSecond ? "per second" : "per cast";
  const now = valueAt(line, enemies, metric);
  const dpsNow = valueAt(line, enemies, "perSecond");
  const basic = line.basicPerSecond[enemies - 1] ?? 0;
  const best = standings(lines, enemies, metric)[0];
  const gain = next ? (next[metric] ?? 0) - now : 0;
  const nextText = !next ? "max rank" : gain > 0 ? `+${fmtDamage(gain, perSecond)} ${unit}` : `nothing ${unit}${rankPower ? "" : " (+8% per rank is off)"}`;
  const rows: [string, string][] = [
    [`vs ${line.basicName}, per second`, basic > 0 ? `${signed(Math.round((dpsNow / basic - 1) * 100))}%` : "·"],
    best && best.skill.id !== line.skill.id ? [`Best at ${enemies}: ${best.skill.name}`, `${fmtDamage(valueAt(best, enemies, metric), perSecond)} ${unit}`] : ["Best attack skill at this count", "this one"],
    ["One more rank adds", nextText],
  ];
  return (
    <dl className="mt-4 space-y-1 border-t border-line pt-2 text-xs">
      {rows.map(([label, value]) => (
        <div key={label} className="flex justify-between gap-3">
          <dt className="text-muted">{label}</dt>
          <dd className="font-bold text-zinc-100">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Controls({ skill, maxLevel, options, onChange }: { skill: Skill; maxLevel: number; options: Options; onChange: (patch: Partial<Options>) => void }) {
  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs text-muted">
      <label className="flex items-center justify-between gap-2">
        Level
        <input type="number" min={1} max={maxLevel} value={options.level} onChange={(e) => onChange({ level: clampInt(e.target.value, 1, maxLevel) })} className={cx(INPUT, "w-16 text-right")} />
      </label>
      <label className="flex items-center justify-between gap-2">
        Rank
        <input type="number" min={1} max={skill.maxRank} value={options.rank} onChange={(e) => onChange({ rank: clampInt(e.target.value, 1, skill.maxRank) })} className={cx(INPUT, "w-16 text-right")} />
      </label>
      <div className="flex items-center justify-between gap-2">
        Gear
        <div className="flex gap-1">
          {GEAR_MODES.map(([mode, label]) => (
            <Button key={mode} active={options.gear === mode} onClick={() => onChange({ gear: mode })}>{label}</Button>
          ))}
        </div>
      </div>
      <Toggle checked={options.belt} onChange={(belt) => onChange({ belt })} label="Side-view rooms" />
      <label className="col-span-2 flex items-center justify-between gap-2">
        Target
        <TargetSelect value={options.target} onChange={(target) => onChange({ target })} className="flex-1" />
      </label>
      <div className="col-span-2">
        <Toggle checked={options.rankPower} onChange={(rankPower) => onChange({ rankPower })} label="+8% damage per rank (tooltip, not confirmed). Off: every rank deals rank 1 damage" />
      </div>
    </div>
  );
}

function facts(line: AttackLine): string[] {
  const { single } = line;
  return [
    `${fmtDamage(single.perHit, true)} per hit`,
    single.hits > 1 ? `${single.hits} hits` : null,
    single.cooldown > 0 ? `cooldown ${single.cooldown.toFixed(1)} s` : null,
    single.manaCost > 0 ? `${single.manaCost} mana` : null,
    single.damageType,
  ].filter((f): f is string => f !== null);
}

const signed = (n: number) => (n > 0 ? `+${n}` : String(n));
