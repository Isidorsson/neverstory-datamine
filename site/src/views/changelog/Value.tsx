// A data value as the changelog shows it: numbers formatted, nothing as "none", objects as compact JSON.
import { formatNumber } from "../../lib/format";

export function Value({ value }: { value: unknown }) {
  if (value === undefined || value === null) return <span className="text-subtle">none</span>;
  if (typeof value === "number") return <span className="font-mono">{formatNumber(value)}</span>;
  if (typeof value === "boolean") return <span className="font-mono">{value ? "yes" : "no"}</span>;
  if (typeof value === "string") return <span className="whitespace-pre-wrap">{value}</span>;
  return <span className="font-mono text-xs wrap-anywhere">{JSON.stringify(value)}</span>;
}
