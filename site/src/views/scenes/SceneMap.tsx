// Top-down plot of a scene's placed objects (x right, z up), colored by what they are.
import type { Placed } from "../../lib/schemas";
import { cx } from "../../ui/primitives";

export type Category = "enemy" | "npc" | "exit" | "interactive" | "ambient";

export const CATEGORY_STYLE: Record<Category, { label: string; color: string }> = {
  enemy: { label: "Enemies", color: "#f87171" },
  npc: { label: "NPCs", color: "#4ade80" },
  exit: { label: "Exits & portals", color: "#a78bfa" },
  interactive: { label: "Interactive", color: "#e2e8f0" },
  ambient: { label: "Ambient & effects", color: "#64748b" },
};

const INTERACTIVE = /Seat|Chest|Campfire|Board|Pickup|Gather|Door|Lever|Dummy|Water/;
const AMBIENT = /Atmosphere|Motes|Fade|Fx|Birds|Light|Volume|Splash/;

export function categorize(placed: Placed): Category {
  const kinds = Object.keys(placed.components).join(" ");
  if (/EnemyController|TrainingDummy/.test(kinds)) return "enemy";
  if (/\bNpc\b/.test(kinds)) return "npc";
  if (/RoomExit|WarpPortal/.test(kinds)) return "exit";
  if (INTERACTIVE.test(kinds)) return "interactive";
  if (AMBIENT.test(kinds)) return "ambient";
  return "interactive";
}

type Props = {
  placed: Placed[];
  shown: Set<Category>;
  selected: string | null;
  labelOf: (placed: Placed) => string;
  onSelect: (path: string) => void;
};

const PADDING = 2;

export function SceneMap({ placed, shown, selected, labelOf, onSelect }: Props) {
  const visible = placed.filter((p) => shown.has(categorize(p)));
  const xs = placed.map((p) => p.position[0]);
  const zs = placed.map((p) => p.position[2]);
  if (xs.length === 0) return null;
  const minX = Math.min(...xs) - PADDING;
  const maxX = Math.max(...xs) + PADDING;
  const minZ = Math.min(...zs) - PADDING;
  const maxZ = Math.max(...zs) + PADDING;
  const width = Math.max(maxX - minX, 4);
  const height = Math.max(maxZ - minZ, 4);
  const unit = Math.max(width, height) / 100;
  return (
    <svg viewBox={`${minX} ${-maxZ} ${width} ${height}`} className="h-full w-full" role="img" aria-label="Top-down map of placed objects">
      <Grid minX={minX} maxX={maxX} minZ={minZ} maxZ={maxZ} unit={unit} />
      {visible.map((p, index) => {
        const category = categorize(p);
        const isSelected = p.path === selected;
        const label = labelOf(p);
        return (
          <g key={`${p.path}#${index}`} transform={`translate(${p.position[0]} ${-p.position[2]})`} onClick={() => onSelect(p.path)} className="cursor-pointer">
            <title>{`${label}\n${p.path}\n(${p.position.join(", ")})`}</title>
            {isSelected && <circle r={unit * 3.2} fill="none" stroke="white" strokeWidth={unit * 0.5} />}
            <circle r={unit * (category === "ambient" ? 1.1 : 1.8)} fill={CATEGORY_STYLE[category].color} opacity={p.active ? 0.95 : 0.35} className="stroke-void" strokeWidth={unit * 0.4} />
            {(category === "enemy" || category === "npc" || category === "exit" || isSelected) && (
              <text y={-unit * 2.8} textAnchor="middle" fontSize={unit * 2.6} className={cx("pointer-events-none select-none stroke-void", isSelected ? "fill-white" : "fill-zinc-300")} paintOrder="stroke" strokeWidth={unit * 0.8}>
                {label}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

function Grid({ minX, maxX, minZ, maxZ, unit }: { minX: number; maxX: number; minZ: number; maxZ: number; unit: number }) {
  const step = niceStep((maxX - minX) / 8);
  const lines = [];
  for (let x = Math.ceil(minX / step) * step; x <= maxX; x += step) {
    lines.push(<line key={`x${x}`} x1={x} x2={x} y1={-maxZ} y2={-minZ} className={x === 0 ? "stroke-line" : "stroke-raised"} strokeWidth={unit * 0.25} />);
  }
  for (let z = Math.ceil(minZ / step) * step; z <= maxZ; z += step) {
    lines.push(<line key={`z${z}`} y1={-z} y2={-z} x1={minX} x2={maxX} className={z === 0 ? "stroke-line" : "stroke-raised"} strokeWidth={unit * 0.25} />);
  }
  return <g>{lines}</g>;
}

export function niceStep(rough: number): number {
  const power = 10 ** Math.floor(Math.log10(Math.max(rough, 1e-6)));
  const scaled = rough / power;
  return (scaled < 1.5 ? 1 : scaled < 3.5 ? 2 : scaled < 7.5 ? 5 : 10) * power;
}
