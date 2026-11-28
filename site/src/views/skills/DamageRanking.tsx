// Ranks attack skills (and basic attacks) by the metric you pick, for your build or every class side by side.
import { formatNumber } from "../../lib/format";
import { playableClasses, resolveCharacter, skillsFor, weaponChoices, type Character } from "../../lib/skills/character";
import { attackRows, basicAttackRow, type DamageRow, type Target } from "../../lib/skills/damage";
import type { Skill, SkillData } from "../../lib/skills/data";
import { useApp } from "../../ui/context";
import { usePersistentState } from "../../ui/hooks";
import { AssetImage, Badge, Button, cx } from "../../ui/primitives";
import { imageUrl } from "../../ui/values";
import { Toggle } from "./BuildPanel";

const METRICS = [
  { id: "perCooldown", label: "Per second", hint: "Damage per second of cooldown: the most a skill adds when cast on cooldown" },
  { id: "perCast", label: "Per cast", hint: "Burst: all hits on all enemies in reach" },
  { id: "perHit", label: "Per hit", hint: "One hit on one enemy" },
  { id: "perMana", label: "Per mana", hint: "Damage of one cast for each point of mana" },
  { id: "nextPoint", label: "Next point", hint: "Extra damage per second from one more rank: where to put your next point" },
] as const;
type MetricId = (typeof METRICS)[number]["id"];
type Scope = "build" | "all";

type RankedRow = DamageRow & { who: string };

const isMetric = (v: unknown): v is MetricId => METRICS.some((m) => m.id === v);
const isScope = (v: unknown): v is Scope => v === "build" || v === "all";
const isBool = (v: unknown): v is boolean => typeof v === "boolean";

type Props = { data: SkillData; character: Character; skills: Skill[]; target: Target };

export function DamageRanking({ data, character, skills, target }: Props) {
  const [metric, setMetric] = usePersistentState<MetricId>("skills.metric", "perCooldown", isMetric);
  const [scope, setScope] = usePersistentState<Scope>("skills.scope", "build", isScope);
  const [showUnusable, setShowUnusable] = usePersistentState("skills.unusable", false, isBool);
  const rows = scope === "build" ? buildRows(data, character, skills, target) : everyClassRows(data, character, target);
  const visible = rows.filter((r) => showUnusable || r.usable || (metric === "nextPoint" && r.learnable));
  const value = (row: DamageRow) => metricValue(row, metric);
  const sorted = [...visible].sort((a, b) => (value(b) ?? -Infinity) - (value(a) ?? -Infinity));
  const best = Math.max(0, ...sorted.map((r) => value(r) ?? 0));
  const hint = METRICS.find((m) => m.id === metric)?.hint;

  return (
    <div className="space-y-4">
      {scope === "build" && <Summary rows={rows} />}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex gap-1" role="group" aria-label="Rank by">
          {METRICS.map((m) => <Button key={m.id} active={metric === m.id} title={m.hint} onClick={() => setMetric(m.id)}>{m.label}</Button>)}
        </div>
        <div className="ml-auto flex items-center gap-3">
          <Toggle checked={showUnusable} onChange={setShowUnusable} label="Show skills you can't use yet" />
          <div className="flex gap-1" role="group" aria-label="Compare">
            <Button active={scope === "build"} onClick={() => setScope("build")}>My build</Button>
            <Button active={scope === "all"} onClick={() => setScope("all")} title="Every class and weapon at your level, gear and target, all skills at max rank">All classes</Button>
          </div>
        </div>
      </div>
      <p className="text-xs text-muted">{hint}{scope === "all" ? ". All classes use max ranks with your level, gear mode and target." : "."}</p>
      <RankTable rows={sorted} value={value} best={best} metric={metric} />
    </div>
  );
}

function buildRows(data: SkillData, character: Character, skills: Skill[], target: Target): RankedRow[] {
  const who = character.gameClass.name;
  return [basicAttackRow(character, data.constants, target), ...attackRows(character, skills, data.constants, target)].map((r) => ({ ...r, who }));
}

function everyClassRows(data: SkillData, character: Character, target: Target): RankedRow[] {
  return playableClasses(data).flatMap((gameClass) =>
    weaponChoices(gameClass).flatMap((weapon) => {
      const other = resolveCharacter(data, { ...character.build, classKey: gameClass.entity.key, weapon, ranks: {}, buffs: [] });
      if (!other) return [];
      const who = weaponChoices(gameClass).length > 1 ? `${gameClass.name} · ${data.weaponName(weapon)}` : gameClass.name;
      const rows = [basicAttackRow(other, data.constants, target), ...attackRows(other, skillsFor(data, other.lineage), data.constants, target)];
      return rows.filter((r) => r.usable || r.note !== "Needs another weapon").map((r) => ({ ...r, key: `${who}:${r.key}`, who }));
    }),
  );
}

function metricValue(row: DamageRow, metric: MetricId): number | null {
  if (metric === "nextPoint") return row.nextPoint?.perCooldown ?? null;
  return row[metric];
}

function Summary({ rows }: { rows: RankedRow[] }) {
  const usable = rows.filter((r) => r.usable && r.skill);
  const rotation = usable.reduce((total, r) => total + (r.perCooldown ?? 0), 0);
  const basic = rows.find((r) => !r.skill);
  const burst = Math.max(0, ...usable.map((r) => r.perCast));
  const nextBest = rows.filter((r) => r.learnable && r.skill && r.nextPoint?.perCooldown).sort((a, b) => (b.nextPoint?.perCooldown ?? 0) - (a.nextPoint?.perCooldown ?? 0))[0];
  const cards: [string, string, string][] = [
    ["Skills on cooldown", formatNumber(round(rotation)), "extra damage per second on top of basic attacks, casting every attack skill the moment it is ready"],
    ["Basic attack", formatNumber(round(basic?.perCooldown ?? 0)), "damage per second from the weapon's combo alone"],
    ["Biggest single cast", formatNumber(round(burst)), "best burst from one skill"],
    ["Best next point", nextBest ? `${nextBest.name} +${formatNumber(round(nextBest.nextPoint?.perCooldown ?? 0))}/s` : "Nothing left", "the rank that adds the most damage per second"],
  ];
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] gap-3">
      {cards.map(([label, value, hint]) => (
        <div key={label} className="rounded-lg border border-line bg-panel/60 px-3 py-2" title={hint}>
          <div className="text-[10px] tracking-wide text-muted uppercase">{label}</div>
          <div className="mt-0.5 truncate font-mono text-lg text-white">{value}</div>
          <div className="text-[11px] text-muted">{hint}</div>
        </div>
      ))}
    </div>
  );
}

function RankTable({ rows, value, best, metric }: { rows: RankedRow[]; value: (r: DamageRow) => number | null; best: number; metric: MetricId }) {
  const { snapshot, href } = useApp();
  return (
    <div className="overflow-x-auto rounded-lg border border-line">
      <table className="w-full text-sm">
        <thead className="bg-panel/80 text-left text-[11px] tracking-wide text-muted uppercase">
          <tr>
            <th className="w-8 px-2 py-2 text-right">#</th>
            <th className="px-2 py-2">Attack</th>
            <th className="w-[22%] px-2 py-2">{METRICS.find((m) => m.id === metric)?.label}</th>
            {NUMERIC_COLUMNS.map((label) => <th key={label} className="px-2 py-2 text-right whitespace-nowrap">{label}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => {
            const v = value(row);
            const icon = row.skill?.entity.icon ? imageUrl(snapshot.assets.url, row.skill.entity.icon) : null;
            return (
              <tr key={row.key} className={cx("border-t border-line/60", !row.usable && "opacity-50")}>
                <td className="px-2 py-1.5 text-right font-mono text-xs text-muted">{index + 1}</td>
                <td className="px-2 py-1.5">
                  <div className="flex items-center gap-2">
                    <AssetImage src={icon} alt="" size={24} />
                    <div className="min-w-0">
                      {row.skill ? (
                        <a href={href({ view: "type", type: "SkillDefinition", key: row.skill.entity.key })} className="font-medium text-zinc-100 hover:underline">{row.name}</a>
                      ) : (
                        <span className="font-medium text-zinc-300">{row.name}</span>
                      )}
                      <div className="flex flex-wrap gap-1 text-[11px] text-muted">
                        <span>{row.who}</span>
                        <Badge tone={row.damageType === "Magic" ? "info" : "default"}>{row.damageType}</Badge>
                        {row.note && <span className={row.usable ? "" : "text-rose-300"}>{row.note}</span>}
                      </div>
                    </div>
                  </div>
                </td>
                <td className="px-2 py-1.5">
                  <div className="flex items-center gap-2">
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-raised">
                      <div className={cx("h-full rounded-full", row.skill ? "bg-accent" : "bg-sky-400/70")} style={{ width: `${best > 0 && v ? (v / best) * 100 : 0}%` }} />
                    </div>
                    <span className="w-14 text-right font-mono text-xs text-zinc-100">{v === null ? "—" : formatNumber(round(v))}</span>
                  </div>
                </td>
                <Num>{row.skill ? `${row.rank}/${row.maxRank}` : "—"}</Num>
                <Num>{formatNumber(round(row.perHit))}</Num>
                <Num>{`${row.hits} × ${row.targetsHit}`}</Num>
                <Num>{formatNumber(round(row.perCast))}</Num>
                <Num>{row.cooldown > 0 ? `${formatNumber(round(row.cooldown))} s` : "—"}</Num>
                <Num>{row.perCooldown === null ? "—" : formatNumber(round(row.perCooldown))}</Num>
                <Num>{row.manaCost || "—"}</Num>
                <Num>{row.perMana === null ? "—" : formatNumber(round(row.perMana))}</Num>
                <Num>{row.nextPoint?.perCooldown ? `+${formatNumber(round(row.nextPoint.perCooldown))}/s` : "—"}</Num>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

const NUMERIC_COLUMNS = ["Rank", "Per hit", "Hits × foes", "Per cast", "Cooldown", "Per second", "Mana", "Per mana", "Next point"];

function Num({ children }: { children: React.ReactNode }) {
  return <td className="px-2 py-1.5 text-right font-mono text-xs whitespace-nowrap text-zinc-300">{children}</td>;
}

const round = (value: number) => Math.round(value * 10) / 10;
