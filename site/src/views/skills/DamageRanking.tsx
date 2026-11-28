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

type Column = { label: string; width: string; metric?: MetricId; cell: (row: DamageRow) => string };

/** Numeric columns, in order. Header and cells come from the same entry, so they always line up. */
const COLUMNS: Column[] = [
  { label: "Rank", width: "4.5rem", cell: (r) => (r.skill ? `${r.rank}/${r.maxRank}` : DASH) },
  { label: "Per hit", width: "5.5rem", metric: "perHit", cell: (r) => fixed(r.perHit) },
  { label: "Hits × foes", width: "6.5rem", cell: (r) => `${r.hits} × ${r.targetsHit}` },
  { label: "Per cast", width: "5.5rem", metric: "perCast", cell: (r) => fixed(r.perCast) },
  { label: "Cooldown", width: "6rem", cell: (r) => (r.cooldown > 0 ? `${fixed(r.cooldown)} s` : DASH) },
  { label: "Per second", width: "6rem", metric: "perCooldown", cell: (r) => (r.perCooldown === null ? DASH : fixed(r.perCooldown)) },
  { label: "Mana", width: "4.5rem", cell: (r) => (r.manaCost ? String(r.manaCost) : DASH) },
  { label: "Per mana", width: "5.5rem", metric: "perMana", cell: (r) => (r.perMana === null ? DASH : fixed(r.perMana)) },
  { label: "Next point", width: "6rem", metric: "nextPoint", cell: (r) => (r.nextPoint?.perCooldown ? `+${fixed(r.nextPoint.perCooldown)}` : DASH) },
];
const DASH = "—";

function RankTable({ rows, value, best, metric }: { rows: RankedRow[]; value: (r: DamageRow) => number | null; best: number; metric: MetricId }) {
  const { snapshot, href } = useApp();
  return (
    <div className="overflow-x-auto rounded-lg border border-line">
      <table className="w-full min-w-[78rem] table-fixed text-sm">
        <colgroup>
          <col style={{ width: "2.75rem" }} />
          <col />
          <col style={{ width: "8rem" }} />
          {COLUMNS.map((c) => <col key={c.label} style={{ width: c.width }} />)}
        </colgroup>
        <thead className="bg-panel/80 text-[11px] tracking-wide text-muted uppercase">
          <tr>
            <th className="px-3 py-2 text-right font-medium">#</th>
            <th className="px-3 py-2 text-left font-medium">Attack</th>
            <th className="px-3 py-2 text-left font-medium" aria-label="Relative to the best">Compared</th>
            {COLUMNS.map((c) => (
              <th key={c.label} className={cx("px-3 py-2 text-right font-medium whitespace-nowrap", c.metric === metric && "text-accent")}>{c.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => {
            const v = value(row);
            const icon = row.skill?.entity.icon ? imageUrl(snapshot.assets.url, row.skill.entity.icon) : null;
            return (
              <tr key={row.key} className={cx("border-t border-line/60 hover:bg-raised/30", !row.usable && "opacity-50")}>
                <td className="px-3 py-2 text-right font-mono text-xs text-muted tabular-nums">{index + 1}</td>
                <td className="px-3 py-2">
                  <div className="flex items-center gap-2.5">
                    <AssetImage src={icon} alt="" size={26} />
                    <div className="min-w-0">
                      {row.skill ? (
                        <a href={href({ view: "type", type: "SkillDefinition", key: row.skill.entity.key })} className="block truncate font-medium text-zinc-100 hover:underline">{row.name}</a>
                      ) : (
                        <span className="block truncate font-medium text-zinc-300">{row.name}</span>
                      )}
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted">
                        <span>{row.who}</span>
                        <Badge tone={row.damageType === "Magic" ? "info" : "default"}>{row.damageType}</Badge>
                        {row.note && <span className={row.usable ? "" : "text-rose-300"}>{row.note}</span>}
                      </div>
                    </div>
                  </div>
                </td>
                <td className="px-3 py-2">
                  <div className="h-2 overflow-hidden rounded-full bg-raised" title={v === null ? undefined : fixed(v)}>
                    <div className={cx("h-full rounded-full", row.skill ? "bg-accent" : "bg-sky-400/70")} style={{ width: `${best > 0 && v ? (v / best) * 100 : 0}%` }} />
                  </div>
                </td>
                {COLUMNS.map((c) => (
                  <td
                    key={c.label}
                    className={cx("px-3 py-2 text-right font-mono text-xs whitespace-nowrap tabular-nums", c.metric === metric ? "font-semibold text-accent" : "text-zinc-300")}
                  >
                    {c.cell(row)}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** One decimal everywhere, so decimal points line up down each column. */
function fixed(value: number): string {
  return value.toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

const round = (value: number) => Math.round(value * 10) / 10;
