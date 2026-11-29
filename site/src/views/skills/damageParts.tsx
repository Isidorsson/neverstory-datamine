// Shared controls of the skill damage views: target-cap pips, the enemy picker and the target select.
import { MAX_TARGETS } from "../../lib/skills/build";
import { useApp } from "../../ui/context";
import { Button, cx } from "../../ui/primitives";

/** Filled: hit. Outlined: the cap allows more. Grey: past the cap. */
export function CapPips({ cap, enemies, color }: { cap: number; enemies: number; color: string }) {
  const hit = Math.min(cap, enemies);
  return (
    <span className="flex gap-[3px]" aria-label={`Hits ${hit} of ${enemies}`}>
      {Array.from({ length: MAX_TARGETS }, (_, i) => (
        <span
          key={i}
          className={cx("size-2.5 rounded-[2px]", i >= cap && "bg-off")}
          style={i < hit ? { background: color } : i < cap ? { border: `1.5px solid ${color}` } : undefined}
        />
      ))}
    </span>
  );
}

export function EnemyPicker({ value, onChange }: { value: number; onChange: (enemies: number) => void }) {
  return (
    <div className="flex gap-1" role="group" aria-label="Enemies in reach">
      {Array.from({ length: MAX_TARGETS }, (_, i) => (
        <Button key={i} active={value === i + 1} onClick={() => onChange(i + 1)} title={`${i + 1} ${i === 0 ? "enemy" : "enemies"}`} className="w-7 px-0">
          {i + 1}
        </Button>
      ))}
    </div>
  );
}

export function TargetSelect({ value, onChange, className }: { value: string | null; onChange: (key: string | null) => void; className?: string }) {
  const { snapshot } = useApp();
  const enemies = [...(snapshot.types.get("EnemyDefinition") ?? [])].sort((a, b) => num(a.record.level) - num(b.record.level));
  return (
    <select value={value ?? ""} onChange={(e) => onChange(e.target.value || null)} className={cx(INPUT, "min-w-0 font-sans", className)} aria-label="Target enemy">
      <option value="">No armor</option>
      {enemies.map((e) => (
        <option key={e.key} value={e.key}>{e.label} (Lv {num(e.record.level)}, {num(e.record.defense)} def)</option>
      ))}
    </select>
  );
}

export const INPUT = "h-7 rounded-md border border-line bg-surface px-2 font-mono text-zinc-100";

const num = (value: unknown) => (typeof value === "number" ? value : 0);
