// Buffs, passives, sustain, mobility and control skills: what each does at your rank and what it adds to damage.
import { formatNumber } from "../../lib/format";
import type { Build } from "../../lib/skills/build";
import type { Character } from "../../lib/skills/character";
import type { Target } from "../../lib/skills/damage";
import type { Skill, SkillData } from "../../lib/skills/data";
import { supportRows, type SupportRow } from "../../lib/skills/support";
import { useApp } from "../../ui/context";
import { AssetImage, Badge, EmptyState } from "../../ui/primitives";
import { imageUrl } from "../../ui/values";
import { Toggle } from "./BuildPanel";

const KIND_ORDER: SupportRow["kind"][] = ["Buff", "Passive", "Sustain", "Mobility", "Control"];
const KIND_TITLE: Record<SupportRow["kind"], string> = {
  Buff: "Buffs",
  Passive: "Passives",
  Sustain: "Sustain & healing",
  Mobility: "Mobility",
  Control: "Control",
};
const KIND_BLURB: Record<SupportRow["kind"], string> = {
  Buff: "Timed effects. Tick one to count it in your stats and the damage ranking.",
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
                <SupportCard key={row.skill.entity.key} row={row} active={build.buffs.includes(row.skill.id)} onToggle={row.kind === "Buff" ? (on) => toggleBuff(row.skill, on) : undefined} />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}

function SupportCard({ row, active, onToggle }: { row: SupportRow; active: boolean; onToggle?: (on: boolean) => void }) {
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
      {onToggle && <div className="mt-2 border-t border-line/60 pt-1.5"><Toggle checked={active} onChange={onToggle} label="Active in my build" /></div>}
    </article>
  );
}
