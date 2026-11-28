// Display formatting: float32 noise, percentages, field labels.

/** 5.599999904632568 -> "5.6". Float32 values carry about 7 significant digits. */
export function formatNumber(value: number): string {
  if (Number.isInteger(value)) return value.toLocaleString("en-US");
  const clean = Number(value.toPrecision(6));
  return clean.toLocaleString("en-US", { maximumFractionDigits: 4 });
}

export function formatPercent(fraction: number): string {
  const percent = Number((fraction * 100).toPrecision(6));
  return `${percent.toLocaleString("en-US", { maximumFractionDigits: 3 })}%`;
}

/** Fields stored as 0..1 fractions that read better as percentages. */
export function isFractionField(name: string): boolean {
  return /(^c|C)hance$/.test(name) || name === "healFraction" || name === "manaFraction" || name === "minCooldownFraction";
}

/** "requiredLevel" -> "Required level", "stats.critChance" -> "Crit chance", "m_Name" -> "Asset name". */
export function humanize(path: string): string {
  const last = path.split(".").at(-1) ?? path;
  if (last === "m_Name") return "Asset name";
  const words = last
    .replace(/^m_/, "")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
    .replace(/_/g, " ")
    .toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** "1 in 6,667" style odds for small drop chances. */
export function formatOdds(fraction: number): string | null {
  if (fraction <= 0 || fraction >= 0.5) return null;
  return `1 in ${Math.round(1 / fraction).toLocaleString("en-US")}`;
}
