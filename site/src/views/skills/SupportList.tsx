// Buffs, passives, sustain, mobility and control skills: what each does at your rank and what it adds to damage.
import { formatNumber } from "../../lib/format";
import type { Build } from "../../lib/skills/build";
import type { Character } from "../../lib/skills/character";
import type { Target } from "../../lib/skills/damage";
import type { Skill, SkillData } from "../../lib/skills/data";
import { supportRows, type SupportRow } from "../../lib/skills/support";
import { GOALS, upgrades, type Goal } from "../../lib/skills/value";
import { useApp } from "../../ui/context";
import { AssetImage, Badge, EmptyState } from "../../ui/primitives";
import { imageUrl } from "../../ui/values";
import { Toggle } from "./BuildPanel";
import { formatGain } from "./UpgradeView";

const KIND_ORDER: SupportRow["kind"][] = ["Buff", "Passive", "Sustain", "Mobility", "Control"];
const KIND_TITLE: Record<SupportRow["kind"], string> = {
  Buff: "Buffs",
  Passive: "Passives",
  Sustain: "Sustain & healing",
  Mobility: "Mobility",
  Control: "Control",
};
const KIND_BLURB: Record<SupportRow["kind"], string> = {
  Buff: "Timed effects. Tick one to count it in your stats and the damage ranking. Gains below count it for its uptime.",
  Passive: "Always on once learned, already counted in your stats.",
  Sustain: "Recovery between fights. No skill heals in combat in this version.",
  Mobility: "Dashes and dodges.",
  Control: "Taunts and crowd control.",
};

type Props = { data: SkillData; character: Character; skills: Skill[]; target: Target; onChange: (build: Build) => void };

export function SupportList({ data, character, skills, target, onChange }: Props) {
  const rows = supportRows(data, character, skills, target);
  if (!rows.length) return <EmptyState title="No support skills">This class line only has attacks.</EmptyState>;
  const { build } = character;
  const gains = gainsBySkill(data, build, target);
  const toggleBuff = (skill: Skill, on: boolean) =>
    onChange({ ...build, buffs: on ? [...new Set([...build.buffs, skill.id])] : build.buffs.filter((id) => id !== skill.id) });
  return (
    <div className="space-y-6">
      {KIND_ORDER.map((kind) => {
        const group = rows.filter((r) => r.kind === kind).sort((a, b) => (b.damageGain ?? 0) - (a.damageGain ?? 0));
        if (!group.length) return null;
        return (
          <section key={kind}>
            <h2 className="text-sm font-semibold text-white">{KIND_TITLE[kind]}</h2>
            <p className="mb-2 text-xs text-muted">{KIND_BLURB[kind]}</p>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(18rem,1fr))] gap-3">
              {group.map((row) => (
                <SupportCard key={row.skill.entity.key} row={row} gains={gains.get(row.skill.id) ?? []} active={build.buffs.includes(row.skill.id)} onToggle={row.kind === "Buff" ? (on) => toggleBuff(row.skill, on) : undefined} />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}

type Gain = { goal: Goal; now: number; next: number | null };

/** Every goal's "gives now" and "next point" per skill, keeping only the goals a skill actually moves. */
function gainsBySkill(data: SkillData, build: Build, target: Target): Map<string, Gain[]> {
  const bySkill = new Map<string, Gain[]>();
  for (const { id: goal } of GOALS) {
    for (const u of upgrades(data, build, target, goal)) {
      if (u.now === 0 && !u.next) continue;
      bySkill.set(u.skill.id, [...(bySkill.get(u.skill.id) ?? []), { goal, now: u.now, next: u.next }]);
    }
  }
  return bySkill;
}

type CardProps = { row: SupportRow; gains: Gain[]; active: boolean; onToggle?: (on: boolean) => void };

function SupportCard({ row, gains, active, onToggle }: CardProps) {
  const { snapshot, href } = useApp();
  const { skill } = row;
  return (
    <article className="rounded-lg border border-line bg-panel/60 p-3">
      <header className="flex items-start gap-2.5">
        <AssetImage src={skill.entity.icon ? imageUrl(snapshot.assets.url, skill.entity.icon) : null} alt="" size={32} />
        <div className="min-w-0 flex-1">
          <a href={href({ view: "type", type: "SkillDefinition", key: skill.entity.key })} className="font-medium text-white hover:underline">{skill.name}</a>
          <div className="mt-0.5 flex flex-wrap gap-1">
            <Badge>{row.rank > 0 ? `Rank ${row.rank}/${skill.maxRank}` : "Not learned"}</Badge>
            {row.damageGain !== null && <Badge tone={row.damageGain > 0 ? "good" : "bad"}>{row.damageGain > 0 ? "+" : ""}{formatNumber(Math.round(row.damageGain * 1000) / 10)}% damage</Badge>}
            {row.uptime !== null && <Badge tone="info">{formatNumber(Math.round(row.uptime * 100))}% uptime</Badge>}
          </div>
        </div>
      </header>
      <ul className="mt-2 space-y-0.5 text-xs text-zinc-200">
        {row.lines.map((line) => <li key={line}>{line}</li>)}
      </ul>
      {gains.length > 0 && (
        <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 border-t border-line/60 pt-1.5 text-[11px]">
          {row.rank > 0 && <><dt className="text-muted">Gives now</dt><dd className="font-mono text-zinc-200">{gains.filter((g) => g.now).map((g) => formatGain(g.goal, g.now)).join(" · ") || "—"}</dd></>}
          <dt className="text-muted">Next point</dt>
          <dd className="font-mono text-emerald-300/90">{row.rank >= skill.maxRank ? "Maxed" : gains.filter((g) => g.next).map((g) => formatGain(g.goal, g.next ?? 0)).join(" · ") || "—"}</dd>
        </dl>
      )}
      {onToggle && <div className="mt-2 border-t border-line/60 pt-1.5"><Toggle checked={active} onChange={onToggle} label="Active in my build" /></div>}
    </article>
  );
}
