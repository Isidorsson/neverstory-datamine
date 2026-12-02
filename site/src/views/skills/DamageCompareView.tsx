// Skill damage: every attack skill ranked against a crowd you pick, each at its own rank.
import { useState } from "react";
import { compareAttacks, standings, valueAt, type AttackLine, type CompareSettings, type Metric } from "../../lib/skills/compare";
import { targetFromRecord } from "../../lib/skills/damage";
import { loadSkillData } from "../../lib/skills/data";
import { capText, clampInt, classColors, colorOf, fmtDamage } from "../../lib/skills/display";
import { useApp } from "../../ui/context";
import { Button, cx, EmptyState } from "../../ui/primitives";
import { Toggle } from "./BuildPanel";
import { CapPips, EnemyPicker, INPUT, TargetSelect } from "./damageParts";

const DEFAULT_SETTINGS: Omit<CompareSettings, "level"> = { gear: "best", belt: true, target: null, rankPower: true };
const DEFAULT_ENEMIES = 5;
const METRICS: [Metric, string][] = [["perSecond", "Per second"], ["perCast", "Per cast"]];
const COLUMNS = "grid-cols-[13rem_6rem_minmax(0,1fr)_5rem_9rem]";

export function DamageCompareView() {
  const { snapshot } = useApp();
  const data = loadSkillData(snapshot);
  const [settings, setSettings] = useState<CompareSettings>({ ...DEFAULT_SETTINGS, level: data.maxLevel });
  const [ranks, setRanks] = useState<Record<string, number>>({});
  const [enemies, setEnemies] = useState(DEFAULT_ENEMIES);
  const [metric, setMetric] = useState<Metric>("perSecond");
  const [shownClass, setShownClass] = useState<string | null>(null);
  // Row order held while ranks are being stepped, so a click never slides another skill under the pointer.
  const [heldOrder, setHeldOrder] = useState<string[] | null>(null);
  const target = targetFromRecord(settings.target ? snapshot.byKey.get(settings.target)?.record : undefined);
  const lines = compareAttacks(data, settings, ranks, target);
  if (lines.length === 0) return <EmptyState title="No attack skills in this snapshot">This version has no skill that deals damage.</EmptyState>;

  const atMax = new Map(compareAttacks(data, settings, {}, target).map((l) => [l.skill.id, l]));
  const scale = Math.max(...[...atMax.values()].map((l) => valueAt(l, l.rows.length, metric)), 1);
  const colors = classColors(lines);
  const ranked = standings(lines.filter((l) => !shownClass || l.className === shownClass), enemies, metric);
  const shown = heldOrder ? [...ranked].sort((a, b) => heldOrder.indexOf(a.skill.id) - heldOrder.indexOf(b.skill.id)) : ranked;
  // Any change but a single rank step re-sorts at once.
  const released = <T,>(apply: (value: T) => void) => (value: T) => {
    setHeldOrder(null);
    apply(value);
  };
  const setRank = (line: AttackLine, rank: number) => {
    if (!heldOrder) setHeldOrder(shown.map((l) => l.skill.id));
    setRanks({ ...ranks, [line.skill.id]: Math.min(line.skill.maxRank, Math.max(1, rank)) });
  };
  const setAll = (rank: number) => setRanks(Object.fromEntries(lines.map((l) => [l.skill.id, Math.min(rank, l.skill.maxRank)])));

  return (
    <div className="h-full overflow-y-auto px-5 py-4">
      <div className="mx-auto max-w-5xl space-y-4">
        <header className="flex flex-wrap items-baseline gap-x-3">
          <h1 className="text-lg font-semibold text-white">Skill damage</h1>
          <p className="text-sm text-muted">Every attack skill against the crowd you pick. Set each skill's rank on its row.</p>
        </header>
        <SettingsBar settings={settings} maxLevel={data.maxLevel} onChange={released(setSettings)} />
        <ViewControls
          lines={lines}
          colors={colors}
          enemies={enemies}
          metric={metric}
          shownClass={shownClass}
          onEnemies={released(setEnemies)}
          onMetric={released(setMetric)}
          onClass={released(setShownClass)}
          onAllRanks={released(setAll)}
        />
        <div className="overflow-x-auto rounded-lg border border-line bg-panel/50 px-4 py-2" onMouseLeave={() => setHeldOrder(null)}>
          <div className="min-w-2xl">
            <div className={cx("grid gap-3 border-b border-line py-1.5 text-[11px] text-muted", COLUMNS)}>
              <span>Skill</span>
              <span className="text-center">Rank</span>
              <span>{metric === "perSecond" ? "Damage per second" : "Damage per cast"} against {enemies} {enemies === 1 ? "enemy" : "enemies"}</span>
              <span className="text-right">{metric === "perSecond" ? "per second" : "per cast"}</span>
              <span>Targets hit</span>
            </div>
            {shown.map((line) => (
              <AttackRow
                key={line.skill.id}
                line={line}
                full={atMax.get(line.skill.id) ?? line}
                place={ranked.indexOf(line) + 1}
                view={{ enemies, metric, scale }}
                color={colorOf(colors, line.className)}
                onRank={(rank) => setRank(line, rank)}
              />
            ))}
          </div>
        </div>
        <p className="text-[11px] text-muted">
          Expected damage after power, crit and the target's defense. Per second means per second of cooldown, cast every time it is ready; mana and cast time are not counted.
          The dashed outline is the skill at max rank, the white tick the class weapon's basic attack per second. Online, the server has the final say.
        </p>
      </div>
    </div>
  );
}

function SettingsBar({ settings, maxLevel, onChange }: { settings: CompareSettings; maxLevel: number; onChange: (settings: CompareSettings) => void }) {
  const set = (patch: Partial<CompareSettings>) => onChange({ ...settings, ...patch });
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-lg border border-line bg-panel/50 px-4 py-3 text-xs text-muted">
      <label className="flex items-center gap-2">
        Level
        <input type="number" min={1} max={maxLevel} value={settings.level} onChange={(e) => set({ level: clampInt(e.target.value, 1, maxLevel) })} className={cx(INPUT, "w-16 text-right")} />
      </label>
      <div className="flex items-center gap-2">
        Gear
        <Button active={settings.gear === "best"} onClick={() => set({ gear: "best" })}>Best</Button>
        <Button active={settings.gear === "none"} onClick={() => set({ gear: "none" })}>None</Button>
      </div>
      <label className="flex items-center gap-2">
        Target
        <TargetSelect value={settings.target} onChange={(target) => set({ target })} className="w-52" />
      </label>
      <Toggle checked={settings.belt} onChange={(belt) => set({ belt })} label="Side-view rooms" />
      <Toggle checked={settings.rankPower} onChange={(rankPower) => set({ rankPower })} label="+8% damage per rank (tooltip, not confirmed)" />
    </div>
  );
}

type ViewControlsProps = {
  lines: AttackLine[];
  colors: Map<string, string>;
  enemies: number;
  metric: Metric;
  shownClass: string | null;
  onEnemies: (enemies: number) => void;
  onMetric: (metric: Metric) => void;
  onClass: (className: string | null) => void;
  onAllRanks: (rank: number) => void;
};

function ViewControls({ lines, colors, enemies, metric, shownClass, onEnemies, onMetric, onClass, onAllRanks }: ViewControlsProps) {
  const topRank = Math.max(...lines.map((l) => l.skill.maxRank));
  return (
    <div className="grid items-center gap-3 md:grid-cols-[1fr_auto] text-xs text-muted">
      <div className="flex flex-wrap items-center gap-2">
        <span className="w-24">Enemies in reach</span>
        <EnemyPicker value={enemies} onChange={onEnemies} />
      </div>
      <div className="flex flex-wrap gap-1 md:justify-end" role="group" aria-label="Measure">
        {METRICS.map(([key, label]) => (
          <Button key={key} active={metric === key} onClick={() => onMetric(key)}>{label}</Button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="w-24">Set every rank</span>
        <div className="flex flex-wrap gap-1">
          {Array.from({ length: topRank }, (_, i) => (
            <Button key={i} onClick={() => onAllRanks(i + 1)} active={lines.every((l) => l.rank === Math.min(i + 1, l.skill.maxRank))} className="w-7 px-0">
              {i + 1}
            </Button>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap gap-1 md:justify-end" role="group" aria-label="Class">
        <Button active={shownClass === null} onClick={() => onClass(null)}>All</Button>
        {[...colors].map(([name, color]) => (
          <Button key={name} active={shownClass === name} onClick={() => onClass(name)}>
            <span className="size-2 rounded-full" style={{ background: color }} />
            {name}
          </Button>
        ))}
      </div>
    </div>
  );
}

type RowProps = {
  line: AttackLine;
  full: AttackLine;
  place: number;
  view: { enemies: number; metric: Metric; scale: number };
  color: string;
  onRank: (rank: number) => void;
};

function AttackRow({ line, full, place, view, color, onRank }: RowProps) {
  const { href } = useApp();
  const { enemies, metric, scale } = view;
  const perSecond = metric === "perSecond";
  const value = valueAt(line, enemies, metric);
  const best = valueAt(full, enemies, metric);
  const pct = (v: number) => `${Math.min(100, (v / scale) * 100)}%`;
  const basic = line.basicPerSecond[enemies - 1] ?? 0;
  const { skill } = line;
  return (
    <div className={cx("grid min-h-13 items-center gap-3 border-b border-line/50 py-1.5 last:border-0", COLUMNS, line.locked && "opacity-60")}>
      <div className="flex min-w-0 items-center gap-2.5">
        <span className="w-4 text-right text-xs text-muted">{place}</span>
        <span className="size-2.5 shrink-0 rounded-full" style={{ background: color }} />
        <div className="min-w-0">
          <a href={href({ view: "type", type: "SkillDefinition", key: skill.entity.key })} className="block truncate text-sm font-bold text-zinc-100 hover:underline">{skill.name}</a>
          <span className="block truncate text-[11px] text-muted">
            {line.locked ? `Needs level ${skill.requiredLevel}` : `${line.className} · ${skill.damageType} · ${line.single.cooldown.toFixed(1)} s`}
          </span>
        </div>
      </div>
      <div className="flex items-center justify-center gap-1">
        <Button onClick={() => onRank(line.rank - 1)} disabled={line.rank <= 1} title={`Lower ${skill.name} rank`} className="w-6 px-0">−</Button>
        <span className="w-6 text-center font-mono text-sm text-zinc-100">{line.rank}</span>
        <Button onClick={() => onRank(line.rank + 1)} disabled={line.rank >= skill.maxRank} title={`Raise ${skill.name} rank`} className="w-6 px-0">+</Button>
      </div>
      <div className="relative h-4.5 rounded-r bg-raised/40">
        <div className="absolute inset-y-0 left-0 rounded-r border border-l-0 border-dashed border-frame-hi" style={{ width: pct(best) }} title={`At rank ${skill.maxRank}: ${fmtDamage(best, perSecond)}`} />
        <div className="absolute inset-y-0 left-0 rounded-r transition-[width] duration-200" style={{ width: pct(value), background: color }} />
        {perSecond && basic > 0 && (
          <div className="absolute -inset-y-1 w-0.5 bg-zinc-200" style={{ left: pct(basic) }} title={`${line.basicName}: ${fmtDamage(basic, true)} per second`} />
        )}
      </div>
      <span className="text-right font-mono text-sm font-bold text-zinc-100">{fmtDamage(value, perSecond)}</span>
      <div className="space-y-1">
        <CapPips cap={line.cap} enemies={enemies} color={color} />
        <span className="block text-[11px] text-muted">{capText(line.cap, enemies)}</span>
      </div>
    </div>
  );
}
