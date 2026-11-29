// A skill's damage at every rank (rows, highest first) against 1 to 8 enemies (columns). Clicking a cell picks that rank and count.
import { MAX_TARGETS } from "../../lib/skills/build";
import type { Metric, RankRow } from "../../lib/skills/compare";
import { cx } from "../../ui/primitives";
import { fmtDamage, hatched, rampCell } from "../../lib/skills/display";

type Props = { grid: RankRow[]; cap: number; metric: Metric; rank: number; enemies: number; onPick: (rank: number, enemies: number) => void };

export function RankGrid({ grid, cap, metric, rank, enemies, onPick }: Props) {
  const value = (row: RankRow, i: number) => row.rows[i]?.[metric] ?? 0;
  const max = Math.max(...grid.map((row) => value(row, MAX_TARGETS - 1)), 1);
  const perSecond = metric === "perSecond";
  return (
    <table className="w-full table-fixed border-separate border-spacing-0.5 text-[11px]">
      <thead>
        <tr className="text-muted">
          <th className="w-14 text-left font-normal">Rank</th>
          {Array.from({ length: MAX_TARGETS }, (_, i) => (
            <th key={i} className={cx("font-normal", i + 1 === cap && "font-bold text-zinc-100")}>
              {i + 1}
              {i + 1 === cap && " cap"}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {[...grid].reverse().map((row) => (
          <tr key={row.rank}>
            <th className={cx("text-left font-normal", row.rank === rank ? "font-bold text-zinc-100" : "text-muted")}>Rank {row.rank}</th>
            {Array.from({ length: MAX_TARGETS }, (_, i) => {
              const v = value(row, i);
              const { background, color } = rampCell(v, max);
              const selected = row.rank === rank && i + 1 === enemies;
              const label = `Rank ${row.rank}, ${i + 1} ${i === 0 ? "enemy" : "enemies"}: ${fmtDamage(v, perSecond)} ${perSecond ? "per second" : "per cast"}${i + 1 > cap ? ", past the cap" : ""}`;
              return (
                <td key={i} className="p-0">
                  <button
                    type="button"
                    onClick={() => onPick(row.rank, i + 1)}
                    title={label}
                    aria-label={label}
                    aria-pressed={selected}
                    className="h-6 w-full rounded-[3px] font-mono font-bold tabular-nums"
                    style={{ background: i + 1 > cap ? hatched(background) : background, color, boxShadow: selected ? "inset 0 0 0 2px #eaf6ff" : undefined }}
                  >
                    {perSecond ? v.toFixed(0) : compact(v)}
                  </button>
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const compact = (v: number) => (v >= 10_000 ? `${(v / 1000).toFixed(0)}k` : Math.round(v).toLocaleString("en-US"));
