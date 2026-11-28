// Planner charts: value by rank (lines) and where damage comes from (one stacked bar). Dark-mode series colors.
import { useState } from "react";
import { cx } from "../../ui/primitives";

/** Categorical series, fixed order, stepped for the dark surface (validated: CVD and normal-vision floors pass). */
export const SERIES_COLORS = ["#3987e5", "#d95926", "#199e70", "#c98500", "#d55181", "#0ca30c", "#9085e9", "#e66767"];
export const MAX_SERIES = SERIES_COLORS.length;

export function seriesColor(index: number): string {
  return SERIES_COLORS[index % MAX_SERIES] ?? "#888";
}

export type Series = { id: string; name: string; color: string; values: number[]; current: number };

const W = 1000;
const H = 250;
const PAD = { top: 16, right: 132, bottom: 32, left: 56 };
const PLOT_W = W - PAD.left - PAD.right;
const PLOT_H = H - PAD.top - PAD.bottom;
const DIRECT_LABEL_LIMIT = 4;

const DEFAULT_CAPTION = "Steep lines are where points pay off most. The dot is your current rank.";

type CurveProps = {
  series: Series[];
  format: (v: number) => string;
  title: string;
  caption?: string;
  /** A flat dashed line to compare against, such as the basic attack. */
  reference?: { name: string; value: number };
};

/** Lines of "what this skill gives" from rank 0 to max, the current rank marked with a dot. */
export function RankCurveChart({ series, format, title, caption = DEFAULT_CAPTION, reference }: CurveProps) {
  const [hover, setHover] = useState<number | null>(null);
  const maxRank = Math.max(1, ...series.map((s) => s.values.length - 1));
  const top = niceMax(Math.max(0, reference?.value ?? 0, ...series.flatMap((s) => s.values)));
  const x = (rank: number) => PAD.left + (rank / maxRank) * PLOT_W;
  const y = (v: number) => PAD.top + PLOT_H - (top > 0 ? (v / top) * PLOT_H : 0);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * top);
  const onMove = (event: React.MouseEvent<SVGRectElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const rank = Math.round(((event.clientX - box.left) / box.width) * maxRank);
    setHover(Math.min(maxRank, Math.max(0, rank)));
  };
  return (
    <figure className="rounded-lg border border-line bg-panel/60 p-3">
      <figcaption className="mb-1 flex flex-wrap items-baseline gap-x-3 text-sm font-medium text-white">
        {title}
        <span className="text-xs font-normal text-muted">{caption}</span>
      </figcaption>
      <div className="relative">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={title}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={PAD.left} x2={PAD.left + PLOT_W} y1={y(t)} y2={y(t)} className="stroke-line" strokeWidth={1} />
              <text x={PAD.left - 8} y={y(t)} dy="0.32em" textAnchor="end" className="fill-muted text-[11px]">{format(t)}</text>
            </g>
          ))}
          {Array.from({ length: maxRank + 1 }, (_, r) => (
            <text key={r} x={x(r)} y={H - PAD.bottom + 18} textAnchor="middle" className="fill-muted text-[11px]">{r}</text>
          ))}
          <text x={PAD.left + PLOT_W / 2} y={H - 2} textAnchor="middle" className="fill-muted text-[11px]">rank</text>
          {reference && reference.value > 0 && (
            <g>
              <line x1={PAD.left} x2={PAD.left + PLOT_W} y1={y(reference.value)} y2={y(reference.value)} className="stroke-zinc-400" strokeWidth={1.5} strokeDasharray="5 4" />
              <text x={PAD.left + 6} y={y(reference.value) - 6} className="fill-muted text-[11px]">{reference.name}</text>
            </g>
          )}
          {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={PAD.top + PLOT_H} className="stroke-zinc-500" strokeWidth={1} />}
          {series.map((s) => (
            <g key={s.id}>
              <polyline points={s.values.map((v, r) => `${x(r)},${y(v)}`).join(" ")} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
              <circle cx={x(s.current)} cy={y(s.values[s.current] ?? 0)} r={5} fill={s.color} className="stroke-panel" strokeWidth={2} />
            </g>
          ))}
          {series.length <= DIRECT_LABEL_LIMIT && directLabels(series, x, y).map((l) => (
            <text key={l.id} x={l.x + 8} y={l.y} dy="0.32em" className="fill-zinc-200 text-[11px]">{l.name}</text>
          ))}
          <rect x={PAD.left} y={PAD.top} width={PLOT_W} height={PLOT_H} fill="transparent" onMouseMove={onMove} onMouseLeave={() => setHover(null)} />
        </svg>
        {hover !== null && (
          <div
            className="pointer-events-none absolute top-2 rounded-md border border-line bg-surface/95 px-2.5 py-1.5 text-xs shadow-lg"
            style={{ left: `${(x(hover) / W) * 100}%`, transform: hover > maxRank / 2 ? "translateX(calc(-100% - 12px))" : "translateX(12px)" }}
          >
            <div className="mb-0.5 font-medium text-white">Rank {hover}</div>
            {reference && reference.value > 0 && (
              <div className="flex items-center gap-2 text-muted">
                <span className="w-2 border-t border-dashed border-zinc-400" />
                <span>{reference.name}</span>
                <span className="ml-auto pl-3 font-mono">{format(reference.value)}</span>
              </div>
            )}
            {series.filter((s) => hover < s.values.length).sort((a, b) => (b.values[hover] ?? 0) - (a.values[hover] ?? 0)).map((s) => (
              <div key={s.id} className="flex items-center gap-2">
                <span className="size-2 rounded-full" style={{ background: s.color }} />
                <span className="text-zinc-300">{s.name}</span>
                <span className="ml-auto pl-3 font-mono text-zinc-100">{format(s.values[hover] ?? 0)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
      {series.length >= 2 && <Legend items={series.map((s) => ({ id: s.id, name: s.name, color: s.color }))} />}
    </figure>
  );
}

/** Labels at each line's end, nudged apart so they never overlap. */
function directLabels(series: Series[], x: (r: number) => number, y: (v: number) => number) {
  const MIN_GAP = 13;
  const labels = series
    .map((s) => ({ id: s.id, name: s.name, x: x(s.values.length - 1), y: y(s.values[s.values.length - 1] ?? 0) }))
    .sort((a, b) => a.y - b.y);
  for (let i = 1; i < labels.length; i++) {
    const prev = labels[i - 1];
    const label = labels[i];
    if (prev && label && label.y - prev.y < MIN_GAP) label.y = prev.y + MIN_GAP;
  }
  return labels;
}

function niceMax(value: number): number {
  if (value <= 0) return 1;
  const magnitude = 10 ** Math.floor(Math.log10(value));
  const step = [1, 2, 2.5, 5, 10].find((m) => m * magnitude >= value) ?? 10;
  return step * magnitude;
}

export function Legend({ items }: { items: { id: string; name: string; color: string; detail?: string }[] }) {
  return (
    <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
      {items.map((item) => (
        <li key={item.id} className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm" style={{ background: item.color }} />
          <span className="text-zinc-300">{item.name}</span>
          {item.detail && <span className="font-mono text-muted">{item.detail}</span>}
        </li>
      ))}
    </ul>
  );
}

export type Part = { id: string; name: string; color: string; value: number };

/** One bar split into parts of a whole, e.g. where your damage per second comes from. */
export function ShareBar({ parts, format, title }: { parts: Part[]; format: (v: number) => string; title: string }) {
  const [hover, setHover] = useState<string | null>(null);
  const total = parts.reduce((sum, p) => sum + p.value, 0);
  if (total <= 0) return null;
  const share = (v: number) => `${Math.round((v / total) * 100)}%`;
  const active = parts.find((p) => p.id === hover);
  return (
    <figure className="rounded-lg border border-line bg-panel/60 p-3">
      <figcaption className="mb-2 flex flex-wrap items-baseline gap-x-3 text-sm font-medium text-white">
        {title}
        <span className="font-mono text-xs font-normal text-muted">{format(total)} total</span>
        <span className="ml-auto text-xs font-normal text-zinc-300">{active ? `${active.name}: ${format(active.value)} (${share(active.value)})` : "Hover a part for its share"}</span>
      </figcaption>
      <div className="flex h-5 gap-0.5" role="img" aria-label={`${title}: ${parts.map((p) => `${p.name} ${share(p.value)}`).join(", ")}`}>
        {parts.filter((p) => p.value > 0).map((p, i, shown) => (
          <div
            key={p.id}
            onMouseEnter={() => setHover(p.id)}
            onMouseLeave={() => setHover(null)}
            className={cx("h-full transition-opacity", i === 0 && "rounded-l", i === shown.length - 1 && "rounded-r", hover && hover !== p.id && "opacity-40")}
            style={{ width: `${(p.value / total) * 100}%`, background: p.color, minWidth: 3 }}
          />
        ))}
      </div>
      <Legend items={parts.map((p) => ({ id: p.id, name: p.name, color: p.color, detail: `${format(p.value)} · ${share(p.value)}` }))} />
    </figure>
  );
}

export type BarItem = { id: string; name: string; detail: string; value: number; color: string };

/** Horizontal bars, longest first, for comparing one number across many attacks. Colors mark the group (class). */
export function RankingBars({ items, format, title, caption, groups }: { items: BarItem[]; format: (v: number) => string; title: string; caption: string; groups: { id: string; name: string; color: string }[] }) {
  const best = Math.max(0, ...items.map((i) => i.value));
  if (best <= 0) return null;
  return (
    <figure className="rounded-lg border border-line bg-panel/60 p-3">
      <figcaption className="mb-2 flex flex-wrap items-baseline gap-x-3 text-sm font-medium text-white">
        {title}
        <span className="text-xs font-normal text-muted">{caption}</span>
      </figcaption>
      <ol className="space-y-1">
        {items.map((item, i) => (
          <li key={item.id} className="grid grid-cols-[1.5rem_minmax(8rem,16rem)_1fr_5.5rem] items-center gap-2 text-xs" title={`${item.name} (${item.detail}): ${format(item.value)}`}>
            <span className="text-right font-mono text-muted">{i + 1}</span>
            <span className="truncate text-zinc-200">{item.name} <span className="text-muted">· {item.detail}</span></span>
            <span className="h-3 rounded-r" style={{ width: `${(item.value / best) * 100}%`, background: item.color, minWidth: 3 }} />
            <span className="text-right font-mono text-zinc-100 tabular-nums">{format(item.value)}</span>
          </li>
        ))}
      </ol>
      {groups.length >= 2 && <Legend items={groups} />}
    </figure>
  );
}
