// Damage ranking charts: your attacks by rank (lines), and the strongest attacks across every class (bars).
import { formatNumber } from "../../lib/format";
import { playableClasses } from "../../lib/skills/character";
import { damageByRank, type CurveMetric, type Target } from "../../lib/skills/damage";
import type { SkillData } from "../../lib/skills/data";
import type { ColumnId } from "../../lib/skills/sort";
import { RankCurveChart, RankingBars, seriesColor, type BarItem, type Series } from "./charts";
import type { RankedRow } from "./RankTable";

const CURVE_METRICS: Record<CurveMetric, { label: string; unit: string }> = {
  perCooldown: { label: "damage per second", unit: "dmg/s" },
  perCast: { label: "damage per cast", unit: "dmg" },
  perHit: { label: "damage per hit", unit: "dmg" },
  perMana: { label: "damage per mana", unit: "dmg per MP" },
};
const TOP_ATTACKS = 10;

/** The chart follows the ranking's sort when it is a damage number, otherwise it shows damage per second. */
export function chartMetric(column: ColumnId): CurveMetric {
  return column === "perCooldown" || column === "perCast" || column === "perHit" || column === "perMana" ? column : "perCooldown";
}

const format = (v: number) => formatNumber(Math.round(v * 10) / 10);

/** Each of your attacks at every rank; colors match the "where your damage comes from" bar. */
export function DamageByRankChart({ data, rows, metric, target }: { data: SkillData; rows: RankedRow[]; metric: CurveMetric; target: Target }) {
  const series: Series[] = rows.flatMap((row, i): Series[] => {
    if (!row.skill || !row.learnable) return [];
    const values = damageByRank(row.character, row.skill, data.constants, target, metric);
    return values.some((v) => v > 0) ? [{ id: row.key, name: row.name, color: seriesColor(i), values, current: row.rank }] : [];
  });
  if (!series.length) return null;
  const basic = rows.find((r) => !r.skill);
  const basicValue = basic ? basic[metric] : null;
  const { label, unit } = CURVE_METRICS[metric];
  return (
    <RankCurveChart
      series={series}
      format={format}
      title={`Your attacks by rank: ${label} (${unit})`}
      caption="Higher is better. The dot is your current rank; the dashed line is your basic attack."
      reference={basic && basicValue ? { name: "Basic attack", value: basicValue } : undefined}
    />
  );
}

/** The strongest attacks across every class and weapon, colored by class. */
export function TopAttacksChart({ data, rows, metric }: { data: SkillData; rows: RankedRow[]; metric: CurveMetric }) {
  const classes = playableClasses(data);
  const colorOf = new Map(classes.map((c, i) => [c.entity.key, seriesColor(i)]));
  const items: BarItem[] = rows
    .filter((r) => r.usable && (r[metric] ?? 0) > 0)
    .sort((a, b) => (b[metric] ?? 0) - (a[metric] ?? 0))
    .slice(0, TOP_ATTACKS)
    .map((r) => ({ id: r.key, name: r.name, detail: r.who, value: r[metric] ?? 0, color: colorOf.get(r.character.gameClass.entity.key) ?? seriesColor(0) }));
  const shown = new Set(items.map((i) => i.color));
  const groups = classes.filter((c) => shown.has(colorOf.get(c.entity.key) ?? "")).map((c) => ({ id: c.entity.key, name: c.name, color: colorOf.get(c.entity.key) ?? "" }));
  const { label } = CURVE_METRICS[metric];
  return <RankingBars items={items} format={format} title={`Top ${items.length} attacks in the game: ${label}`} caption="Longer is better. Colors show the class." groups={groups} />;
}
