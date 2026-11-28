// The damage ranking table: sortable columns, per-row rank steppers, and a per-rank breakdown when a row is opened.
import { Fragment, useState } from "react";
import type { Character } from "../../lib/skills/character";
import { attackRow, type DamageRow, type Target } from "../../lib/skills/damage";
import type { Skill, SkillData } from "../../lib/skills/data";
import { sortValue, type ColumnId, type Sort } from "../../lib/skills/sort";
import { useApp } from "../../ui/context";
import { AssetImage, Badge, cx } from "../../ui/primitives";
import { imageUrl } from "../../ui/values";

export type RankedRow = DamageRow & { who: string; character: Character };

type Column = { id: ColumnId; label: string; width: string; cell: (row: DamageRow) => string };

const DASH = "—";

/** Numeric columns, in order. Header and cells come from the same entry, so they always line up. */
export const COLUMNS: Column[] = [
  { id: "rank", label: "Rank", width: "7rem", cell: (r) => (r.skill ? `${r.rank}/${r.maxRank}` : DASH) },
  { id: "perHit", label: "Per hit", width: "5.5rem", cell: (r) => fixed(r.perHit) },
  { id: "hits", label: "Hits × foes", width: "6.5rem", cell: (r) => `${r.hits} × ${r.targetsHit}` },
  { id: "perCast", label: "Per cast", width: "5.5rem", cell: (r) => fixed(r.perCast) },
  { id: "cooldown", label: "Cooldown", width: "6rem", cell: (r) => (r.cooldown > 0 ? `${fixed(r.cooldown)} s` : DASH) },
  { id: "perCooldown", label: "Per second", width: "6rem", cell: (r) => (r.perCooldown === null ? DASH : fixed(r.perCooldown)) },
  { id: "mana", label: "Mana", width: "4.5rem", cell: (r) => (r.manaCost ? String(r.manaCost) : DASH) },
  { id: "perMana", label: "Per mana", width: "5.5rem", cell: (r) => (r.perMana === null ? DASH : fixed(r.perMana)) },
  { id: "nextPoint", label: "Next point", width: "6rem", cell: (r) => (r.nextPoint?.perCooldown ? `+${fixed(r.nextPoint.perCooldown)}` : DASH) },
];

type Props = {
  rows: RankedRow[];
  sort: Sort;
  onSort: (sort: Sort) => void;
  /** Present when ranks can be edited (your own build). */
  onRank?: (skill: Skill, rank: number) => void;
  data: SkillData;
  target: Target;
};

export function RankTable({ rows, sort, onSort, onRank, data, target }: Props) {
  const { snapshot, href } = useApp();
  const [open, setOpen] = useState<string | null>(null);
  const best = Math.max(0, ...rows.map((r) => Math.abs(sortValue(r, sort.column) ?? 0)));
  const clickHeader = (column: ColumnId) =>
    onSort(sort.column === column ? { column, dir: sort.dir === "desc" ? "asc" : "desc" } : { column, dir: "desc" });
  return (
    <div className="overflow-x-auto rounded-lg border border-line">
      <table className="w-full min-w-[80rem] table-fixed text-sm">
        <colgroup>
          <col style={{ width: "3.25rem" }} />
          <col />
          <col style={{ width: "8rem" }} />
          {COLUMNS.map((c) => <col key={c.id} style={{ width: c.width }} />)}
        </colgroup>
        <thead className="bg-panel/80 text-[11px] tracking-wide text-muted uppercase">
          <tr>
            <th className="px-3 py-2 text-right font-medium">#</th>
            <th className="px-3 py-2 text-left font-medium">Attack</th>
            <th className="px-3 py-2 text-left font-medium">Compared</th>
            {COLUMNS.map((c) => (
              <th key={c.id} className="p-0 text-right font-medium" aria-sort={sort.column === c.id ? (sort.dir === "desc" ? "descending" : "ascending") : "none"}>
                <button type="button" onClick={() => clickHeader(c.id)} className={cx("w-full px-3 py-2 text-right whitespace-nowrap uppercase hover:text-zinc-200", sort.column === c.id && "text-accent")}>
                  {c.label}
                  <span className="ml-0.5 inline-block w-2">{sort.column === c.id ? (sort.dir === "desc" ? "↓" : "↑") : ""}</span>
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => {
            const v = sortValue(row, sort.column);
            const icon = row.skill?.entity.icon ? imageUrl(snapshot.assets.url, row.skill.entity.icon) : null;
            const isOpen = open === row.key;
            return (
              <Fragment key={row.key}>
                <tr className={cx("border-t border-line/60 hover:bg-raised/30", !row.usable && "opacity-60", isOpen && "bg-raised/30")}>
                  <td className="px-2 py-2 text-right">
                    {row.skill ? (
                      <button type="button" onClick={() => setOpen(isOpen ? null : row.key)} aria-expanded={isOpen} title="Damage at every rank" className="inline-flex items-center gap-1 font-mono text-xs text-muted hover:text-zinc-100">
                        <span className={cx("inline-block transition-transform", isOpen && "rotate-90")}>›</span>
                        {index + 1}
                      </button>
                    ) : (
                      <span className="font-mono text-xs text-muted">{index + 1}</span>
                    )}
                  </td>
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
                      <div className={cx("h-full rounded-full", row.skill ? "bg-accent" : "bg-sky-400/70")} style={{ width: `${best > 0 && v ? (Math.abs(v) / best) * 100 : 0}%` }} />
                    </div>
                  </td>
                  {COLUMNS.map((c) => (
                    <td key={c.id} className={cx("px-3 py-2 text-right font-mono text-xs whitespace-nowrap tabular-nums", sort.column === c.id ? "font-semibold text-accent" : "text-zinc-300")}>
                      {c.id === "rank" && onRank && row.skill ? <Stepper row={row} skill={row.skill} onRank={onRank} /> : c.cell(row)}
                    </td>
                  ))}
                </tr>
                {isOpen && row.skill && (
                  <tr className="bg-raised/20">
                    <td colSpan={COLUMNS.length + 3} className="px-4 pt-1 pb-3">
                      <RankBreakdown row={row} skill={row.skill} data={data} target={target} onRank={onRank} />
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function Stepper({ row, skill, onRank }: { row: DamageRow; skill: Skill; onRank: (skill: Skill, rank: number) => void }) {
  const step = (delta: number) => (event: React.MouseEvent) => onRank(skill, event.shiftKey ? (delta > 0 ? skill.maxRank : 0) : row.rank + delta);
  const button = "grid size-5 place-items-center rounded border border-line bg-surface text-[11px] hover:bg-raised disabled:opacity-30";
  return (
    <span className="inline-flex items-center gap-1.5">
      <button type="button" className={button} disabled={row.rank <= 0} onClick={step(-1)} aria-label={`Lower ${skill.name}`}>−</button>
      <span className="w-9 text-center">{row.rank}/{row.maxRank}</span>
      <button type="button" className={button} disabled={row.rank >= row.maxRank} onClick={step(1)} aria-label={`Raise ${skill.name}`}>+</button>
    </span>
  );
}

/** Per cast and per second at every rank, with the current rank marked. Clicking a rank sets it. */
function RankBreakdown({ row, skill, data, target, onRank }: { row: RankedRow; skill: Skill; data: SkillData; target: Target; onRank?: (skill: Skill, rank: number) => void }) {
  const ranks = Array.from({ length: skill.maxRank }, (_, i) => i + 1);
  const at = ranks.map((rank) => attackRow(row.character, skill, data.constants, target, rank));
  const first = at[0];
  return (
    <div className="overflow-x-auto">
      <table className="text-xs">
        <tbody>
          <tr>
            <th className="pr-3 text-left font-normal text-muted">Rank</th>
            {ranks.map((rank) => (
              <td key={rank} className="px-1 text-center">
                <button
                  type="button"
                  disabled={!onRank}
                  onClick={() => onRank?.(skill, rank)}
                  className={cx("w-14 rounded px-1 py-0.5 font-mono", rank === row.rank ? "bg-accent/20 text-accent" : "text-zinc-300 enabled:hover:bg-raised")}
                >
                  {rank}
                </button>
              </td>
            ))}
          </tr>
          <BreakdownLine label="Per cast" values={at.map((r) => r.perCast)} current={row.rank} />
          <BreakdownLine label="Per second" values={at.map((r) => r.perCooldown)} current={row.rank} />
          <BreakdownLine label="Cooldown" values={at.map((r) => r.cooldown)} current={row.rank} suffix=" s" />
          <tr>
            <th className="pr-3 text-left font-normal text-muted">vs rank 1</th>
            {at.map((r, i) => (
              <td key={i} className="px-1 text-center font-mono text-emerald-300/90">
                {first && first.perCast > 0 && i > 0 ? `+${Math.round((r.perCast / first.perCast - 1) * 100)}%` : DASH}
              </td>
            ))}
          </tr>
        </tbody>
      </table>
    </div>
  );
}

function BreakdownLine({ label, values, current, suffix = "" }: { label: string; values: (number | null)[]; current: number; suffix?: string }) {
  return (
    <tr>
      <th className="pr-3 text-left font-normal text-muted">{label}</th>
      {values.map((v, i) => (
        <td key={i} className={cx("px-1 text-center font-mono", i + 1 === current ? "text-accent" : "text-zinc-300")}>
          {v === null ? DASH : `${fixed(v)}${suffix}`}
        </td>
      ))}
    </tr>
  );
}

/** One decimal everywhere, so decimal points line up down each column. */
export function fixed(value: number): string {
  return value.toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}
