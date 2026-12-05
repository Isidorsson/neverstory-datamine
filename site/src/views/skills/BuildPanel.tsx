// Left column of the planner: who you are (class, level, weapon), your ranks, and the rarer settings folded away.
import { useState } from "react";
import { formatNumber, formatPercent } from "../../lib/format";
import { DEFAULT_BUILD, FIGHT_LENGTHS, MAX_TARGETS, type Build } from "../../lib/skills/build";
import { playableClasses, weaponChoices, weaponHasItems, type Character } from "../../lib/skills/character";
import type { Skill, SkillData } from "../../lib/skills/data";
import { clampInt } from "../../lib/skills/display";
import { useApp } from "../../ui/context";
import { AssetImage, Button, buttonLook, cx } from "../../ui/primitives";
import { imageUrl } from "../../ui/values";
import { EntityLink } from "../detail/links";
import { AttributeList } from "./AttributeList";
import { RankList } from "./RankList";

type Props = { data: SkillData; character: Character; skills: Skill[]; onChange: (build: Build) => void };

export function BuildPanel({ data, character, skills, onChange }: Props) {
  const { build } = character;
  const set = (patch: Partial<Build>) => onChange({ ...build, ...patch });
  return (
    <aside className="flex shrink-0 flex-col gap-4 border-line max-md:border-b md:w-72 md:overflow-y-auto md:border-r bg-panel/30 p-4 text-sm">
      <ClassPicker data={data} character={character} onPick={(classKey) => set({ classKey, weapon: -1 })} />
      <Field label="Level" hint={`1 to ${data.maxLevel}`}>
        <div className="flex items-center gap-2">
          <input type="range" min={1} max={data.maxLevel} value={build.level} onChange={(e) => set({ level: Number(e.target.value) })} className="flex-1 accent-accent" aria-label="Level" />
          <input type="number" min={1} max={data.maxLevel} value={build.level} onChange={(e) => set({ level: clampInt(e.target.value, 1, data.maxLevel) })} className="h-7 w-14 rounded-md border border-line bg-surface px-2 text-right font-mono" aria-label="Level value" />
        </div>
      </Field>
      {weaponChoices(character.gameClass).length > 1 && (
        <Field label="Weapon">
          <div className="flex flex-wrap gap-1">
            {weaponChoices(character.gameClass).map((w) => {
              const real = weaponHasItems(data, w);
              return (
                <Button key={w} active={character.weapon === w} disabled={!real} onClick={() => set({ weapon: w })} title={real ? undefined : `The class can use it, but this version has no ${data.weaponName(w).toLowerCase()} items yet`}>
                  {data.weaponName(w)}
                </Button>
              );
            })}
          </div>
          {weaponChoices(character.gameClass).some((w) => !weaponHasItems(data, w)) && (
            <p className="mt-1 text-[11px] text-muted">
              {weaponChoices(character.gameClass).filter((w) => !weaponHasItems(data, w)).map((w) => data.weaponName(w)).join(", ")}: no items in this version yet.
            </p>
          )}
        </Field>
      )}
      <Field label="Your ranks">
        <RankList character={character} skills={skills} onChange={onChange} />
      </Field>
      <Field label="Your attributes">
        <AttributeList build={build} onChange={onChange} />
      </Field>
      <details className="border-t border-line pt-3">
        <summary className="cursor-pointer text-xs text-muted hover:text-zinc-200">Gear, target and calculation</summary>
        <div className="mt-3 space-y-4">
          <Field label="Gear">
            <div className="flex gap-1">
              <Button active={build.gear === "best"} onClick={() => set({ gear: "best" })} title="Highest damage item per slot you can wear at this level">Best for level</Button>
              <Button active={build.gear === "none"} onClick={() => set({ gear: "none" })}>None</Button>
            </div>
            {character.gear.length > 0 && (
              <ul className="mt-2 space-y-1 text-xs">
                {character.gear.map((g) => (
                  <li key={g.entity.key} className="flex items-center gap-2">
                    <span className="w-16 shrink-0 text-muted">{data.slotName(g.slot)}</span>
                    <EntityLink entity={g.entity} size={16} />
                  </li>
                ))}
              </ul>
            )}
          </Field>
          <TargetPicker build={build} onChange={set} />
          <Field label="Calculation">
            <Toggle checked={build.rankPower} onChange={(rankPower) => set({ rankPower })} label="+8% damage and buff per rank (tooltip)" />
            <Toggle checked={build.belt} onChange={(belt) => set({ belt })} label="Side-view rooms (% weapon damage, area hits up to 5)" />
          </Field>
          <Field label="Fight length">
            <div className="flex gap-1">
              {FIGHT_LENGTHS.map((seconds) => (
                <Button key={seconds} active={build.fight === seconds} onClick={() => set({ fight: seconds })} title="Your full mana pool plus in-combat regen pays for skills over this long">
                  {seconds < 60 ? `${seconds} s` : `${seconds / 60} min`}
                </Button>
              ))}
            </div>
          </Field>
          <Stats character={character} />
        </div>
      </details>
      <Actions build={build} maxLevel={data.maxLevel} onChange={onChange} />
    </aside>
  );
}

function ClassPicker({ data, character, onPick }: { data: SkillData; character: Character; onPick: (classKey: string) => void }) {
  const { snapshot } = useApp();
  return (
    <Field label="Class">
      <div className="grid grid-cols-2 gap-1.5">
        {playableClasses(data).map((c) => {
          const active = c.entity.key === character.gameClass.entity.key;
          return (
            <button
              key={c.entity.key}
              type="button"
              onClick={() => onPick(c.entity.key)}
              aria-pressed={active}
              className={cx(buttonLook(active ? "primary" : "secondary"), "btn-sm flex items-center gap-2 px-2 py-1.5 text-left text-[11px]")}
            >
              <AssetImage src={c.entity.icon ? imageUrl(snapshot.assets.url, c.entity.icon) : null} alt="" size={20} />
              <span className="truncate">{c.name}</span>
            </button>
          );
        })}
      </div>
      <p className="mt-1.5 text-xs text-muted">{character.lineage.map((c) => c.name).join(" → ")}</p>
    </Field>
  );
}

function TargetPicker({ build, onChange }: { build: Build; onChange: (patch: Partial<Build>) => void }) {
  const { snapshot } = useApp();
  const enemies = [...(snapshot.types.get("EnemyDefinition") ?? [])].sort((a, b) => num(a.record.level) - num(b.record.level));
  return (
    <Field label="Target">
      <select
        value={build.target ?? ""}
        onChange={(e) => onChange({ target: e.target.value || null })}
        className="h-8 w-full rounded-md border border-line bg-surface px-2"
        aria-label="Target enemy"
      >
        <option value="">No armor</option>
        {enemies.map((e) => (
          <option key={e.key} value={e.key}>
            {e.label} (Lv {num(e.record.level)}, {num(e.record.defense)} def)
          </option>
        ))}
      </select>
      <label className="mt-2 flex items-center justify-between gap-2 text-xs text-muted">
        Enemies in reach (area attacks)
        <input
          type="number"
          min={1}
          max={MAX_TARGETS}
          value={build.targets}
          onChange={(e) => onChange({ targets: Math.min(MAX_TARGETS, Math.max(1, Math.round(Number(e.target.value)) || 1)) })}
          className="h-7 w-14 rounded-md border border-line bg-surface px-2 text-right font-mono text-zinc-100"
        />
      </label>
    </Field>
  );
}

function Stats({ character }: { character: Character }) {
  const s = character.stats;
  const rows: [string, string][] = [
    ["Attack power", formatNumber(round(s.attackPower))],
    ["Melee / ranged power", `${formatNumber(round(s.meleePower))} / ${formatNumber(round(s.rangedPower))}`],
    ["Spell power", formatNumber(round(s.spellPower))],
    ["Crit chance", formatPercent(Math.min(1, s.critChance))],
    ["Crit damage", `×${formatNumber(round(s.critDamage))}`],
    ["Cooldown reduction", formatPercent(s.cooldownReduction)],
  ];
  return (
    <Field label="Your stats">
      <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 text-xs">
        {rows.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-muted">{label}</dt>
            <dd className="text-right font-mono text-zinc-100">{value}</dd>
          </div>
        ))}
      </dl>
      {character.activeEffects.length > 0 && (
        <p className="mt-2 text-xs text-emerald-300">Active: {character.activeEffects.map((a) => a.effect.name).join(", ")}</p>
      )}
    </Field>
  );
}

function Actions({ build, maxLevel, onChange }: { build: Build; maxLevel: number; onChange: (build: Build) => void }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch (error) {
      console.warn("Clipboard unavailable", error);
    }
  };
  return (
    <div className="mt-auto flex flex-wrap gap-1.5 border-t border-line pt-3">
      <Button onClick={() => void copy()} title="The URL holds the whole build">{copied ? "Copied" : "Copy build link"}</Button>
      <Button onClick={() => onChange({ ...DEFAULT_BUILD, level: maxLevel, classKey: build.classKey })}>Reset</Button>
    </div>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="mb-1.5 flex items-baseline justify-between text-[10px] font-semibold tracking-widest text-subtle uppercase">
        {label}
        {hint && <span className="font-normal tracking-normal normal-case">{hint}</span>}
      </h2>
      {children}
    </section>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (checked: boolean) => void; label: string }) {
  return (
    <label className="flex cursor-pointer items-center gap-2 py-0.5 text-xs text-zinc-300">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="accent-accent" />
      {label}
    </label>
  );
}

const num = (value: unknown) => (typeof value === "number" ? value : 0);
const round = (value: number) => Math.round(value * 100) / 100;
