// Sorting for the damage ranking: what each column sorts by, with empty values always last.
import type { DamageRow } from "./damage";

export type ColumnId = "rank" | "perHit" | "hits" | "perCast" | "cooldown" | "perCooldown" | "mana" | "perMana" | "nextPoint";
export type Sort = { column: ColumnId; dir: "asc" | "desc" };

export function sortValue(row: DamageRow, column: ColumnId): number | null {
  switch (column) {
    case "rank":
      return row.skill ? row.rank : null;
    case "hits":
      return row.hits * row.targetsHit;
    case "cooldown":
      return row.cooldown > 0 ? row.cooldown : null;
    case "mana":
      return row.manaCost || null;
    case "nextPoint":
      return row.nextPoint?.perCooldown ?? null;
    default:
      return row[column];
  }
}

/** Rows with no value for the column always go last, whichever way the sort runs. */
export function sortRows<R extends DamageRow>(rows: R[], sort: Sort): R[] {
  const sign = sort.dir === "desc" ? -1 : 1;
  return [...rows].sort((a, b) => {
    const x = sortValue(a, sort.column);
    const y = sortValue(b, sort.column);
    if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1;
    return (x - y) * sign;
  });
}
