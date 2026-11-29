// An attack skill's page: its damage per cast and per second against 1 to 8 enemies, at a level, rank and gear you pick.
import { useState } from "react";
import { formatNumber } from "../../lib/format";
import type { Entity } from "../../lib/model";
import { MAX_LEVEL, serializeBuild, type GearMode } from "../../lib/skills/build";
import { isAttack, targetFromRecord } from "../../lib/skills/damage";
import { loadSkillData, type Skill, type SkillData } from "../../lib/skills/data";
import { damageByEnemies, skillBuild, type SkillDamageOptions } from "../../lib/skills/skillDamage";
import { useApp } from "../../ui/context";
import { Button, cx, Section } from "../../ui/primitives";
import { Toggle } from "../skills/BuildPanel";

export function SkillDamageSection({ entity }: { entity: Entity }) {
  const { snapshot } = useApp();
  const data = loadSkillData(snapshot);
  const skill = data.skills.find((s) => s.entity.key === entity.key);
  if (!skill || !isAttack(skill)) return null;
  return <SkillDamage key={entity.key} data={data} skill={skill} />;
}

function SkillDamage({ data, skill }: { data: SkillData; skill: Skill }) {
  const { snapshot, href } = useApp();
  const [options, setOptions] = useState<SkillDamageOptions>({ level: Math.max(1, skill.requiredLevel), rank: 1, gear: "best", belt: true, target: null });
  const set = (patch: Partial<SkillDamageOptions>) => setOptions({ ...options, ...patch });
  const build = skillBuild(data, skill, options);
  if (!build) return null;
  const target = targetFromRecord(options.target ? snapshot.byKey.get(options.target)?.record : undefined);
  const table = damageByEnemies(data, build, skill, target);
  const { single } = table;
  const facts = [
    `${fmt(single.perHit)} per hit`,
    single.hits > 1 ? `${single.hits} hits` : null,
    single.cooldown > 0 ? `cooldown ${fmt(single.cooldown)} s` : null,
    single.manaCost > 0 ? `${single.manaCost} mana` : null,
    single.damageType,
  ].filter(Boolean);

  return (
    <Section title="Damage" actions={<a href={href({ view: "skills", build: serializeBuild(build) })} className="text-xs text-sky-300 hover:underline">Open in planner</a>}>
      <Controls skill={skill} options={options} onChange={set} />
      <p className="mt-3 text-xs text-zinc-300">{facts.join(" · ")}</p>
      <table className="mt-2 w-full text-sm">
        <thead>
          <tr className="text-[11px] text-muted">
            <th className="py-1 text-left font-normal">Enemies</th>
            <th className="py-1 text-right font-normal">Per cast</th>
            <th className="py-1 text-right font-normal">Per second</th>
          </tr>
        </thead>
        <tbody className="font-mono">
          {table.rows.map((row) => {
            const capped = row.enemies > table.cap;
            return (
              <tr key={row.enemies} className={cx("border-t border-line", capped && "text-subtle")}>
                <td className="py-1">
                  {row.enemies}
                  {row.enemies === table.cap && <span className="ml-2 font-sans text-[11px] text-accent">cap</span>}
                </td>
                <td className="py-1 text-right">{fmt(row.perCast)}</td>
                <td className="py-1 text-right">{row.perSecond === null ? "·" : fmt(row.perSecond)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="mt-2 text-[11px] text-muted">
        Expected damage after power, crit and the target's defense, cast on every cooldown. Mana and cast time are not counted. Online, the server has the final say.
      </p>
    </Section>
  );
}

type ControlsProps = { skill: Skill; options: SkillDamageOptions; onChange: (patch: Partial<SkillDamageOptions>) => void };

function Controls({ skill, options, onChange }: ControlsProps) {
  const { snapshot } = useApp();
  const enemies = [...(snapshot.types.get("EnemyDefinition") ?? [])].sort((a, b) => num(a.record.level) - num(b.record.level));
  const input = "h-7 rounded-md border border-line bg-surface px-2 font-mono text-zinc-100";
  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs text-muted">
      <label className="flex items-center justify-between gap-2">
        Level
        <input type="number" min={1} max={MAX_LEVEL} value={options.level} onChange={(e) => onChange({ level: clampInt(e.target.value, 1, MAX_LEVEL) })} className={cx(input, "w-16 text-right")} />
      </label>
      <label className="flex items-center justify-between gap-2">
        Rank
        <input type="number" min={1} max={skill.maxRank} value={options.rank} onChange={(e) => onChange({ rank: clampInt(e.target.value, 1, skill.maxRank) })} className={cx(input, "w-16 text-right")} />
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
        <select value={options.target ?? ""} onChange={(e) => onChange({ target: e.target.value || null })} className={cx(input, "min-w-0 flex-1 font-sans")} aria-label="Target enemy">
          <option value="">No armor</option>
          {enemies.map((e) => (
            <option key={e.key} value={e.key}>{e.label} (Lv {num(e.record.level)}, {num(e.record.defense)} def)</option>
          ))}
        </select>
      </label>
    </div>
  );
}

const GEAR_MODES: [GearMode, string][] = [["best", "Best"], ["none", "None"]];

const fmt = (value: number) => formatNumber(Math.round(value * 10) / 10);
const num = (value: unknown) => (typeof value === "number" ? value : 0);

function clampInt(raw: string, min: number, max: number): number {
  const value = Math.round(Number(raw));
  return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : min;
}
