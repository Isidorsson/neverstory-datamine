// Ranks attack skills (and basic attacks) for your build or every class side by side, at the ranks you choose.
import { formatNumber } from "../../lib/format";
import type { Build } from "../../lib/skills/build";
import { availableWeapons, playableClasses, resolveCharacter, skillsFor, type Character } from "../../lib/skills/character";
import { attackRows, basicAttackRow, type Target } from "../../lib/skills/damage";
import type { Skill, SkillData } from "../../lib/skills/data";
import { highestRank, ranksAt, sharedRank } from "../../lib/skills/planner";
import { bestWeapon } from "../../lib/skills/value";
import { usePersistentState } from "../../ui/hooks";
import { Button } from "../../ui/primitives";
import { Toggle } from "./BuildPanel";
import { chartMetric, DamageByRankChart, TopAttacksChart } from "./DamageCharts";
import { seriesColor, ShareBar, type Part } from "./charts";
import { PlanPoints, RankSlider } from "./RankControls";
import { sortRows, type ColumnId, type Sort } from "../../lib/skills/sort";
import { COLUMNS, RankTable, type RankedRow } from "./RankTable";

const METRICS: { id: ColumnId; label: string; hint: string }[] = [
  { id: "perCooldown", label: "Per second", hint: "Damage per second of cooldown: the most a skill adds when cast on cooldown" },
  { id: "perCast", label: "Per cast", hint: "Burst: all hits on all enemies in reach" },
  { id: "perHit", label: "Per hit", hint: "One hit on one enemy" },
  { id: "perMana", label: "Per mana", hint: "Damage of one cast for each point of mana" },
  { id: "nextPoint", label: "Next point", hint: "Extra damage per second from one more rank: where to put your next point" },
];
type Scope = "build" | "all";

const DEFAULT_SORT: Sort = { column: "perCooldown", dir: "desc" };
const isSort = (v: unknown): v is Sort =>
  typeof v === "object" && v !== null && "column" in v && "dir" in v &&
  COLUMNS.some((c) => c.id === v.column) && (v.dir === "asc" || v.dir === "desc");
const isScope = (v: unknown): v is Scope => v === "build" || v === "all";
const isBool = (v: unknown): v is boolean => typeof v === "boolean";
type WeaponMode = "best" | "every";

type Props = { data: SkillData; character: Character; skills: Skill[]; target: Target; onChange: (build: Build) => void };

export function DamageRanking({ data, character, skills, target, onChange }: Props) {
  const [sort, setSort] = usePersistentState<Sort>("skills.sort", DEFAULT_SORT, isSort);
  const [scope, setScope] = usePersistentState<Scope>("skills.scope", "build", isScope);
  const [showUnusable, setShowUnusable] = usePersistentState("skills.unusable", false, isBool);
  const [showBasic, setShowBasic] = usePersistentState("skills.basic", true, isBool);
  const [everyWeapon, setEveryWeapon] = usePersistentState("skills.everyWeapon", false, isBool);
  const hasWeaponChoice = playableClasses(data).some((c) => availableWeapons(data, c).length > 1);
  const build = character.build;
  const mine = scope === "build";
  const rows = mine ? buildRows(data, character, skills, target) : everyClassRows(data, character, target, everyWeapon && hasWeaponChoice ? "every" : "best");
  const visible = rows.filter((r) => (showBasic || r.skill) && (showUnusable || r.usable || (mine && r.learnable)));
  const sorted = sortRows(visible, sort);
  const hint = METRICS.find((m) => m.id === sort.column)?.hint ?? `Sorted by ${COLUMNS.find((c) => c.id === sort.column)?.label.toLowerCase()}`;

  const setRank = (skill: Skill, rank: number) =>
    onChange({ ...build, ranks: { ...build.ranks, [skill.id]: Math.min(skill.maxRank, Math.max(0, rank)) } });
  const compareMax = highestRank(data.skills);

  return (
    <div className="space-y-4">
      {mine && <Summary rows={rows} />}
      {mine && <ShareBar parts={damageParts(rows)} format={(v) => `${formatNumber(round(v))}/s`} title="Where your damage per second comes from" />}
      <div className="flex flex-wrap items-center gap-2">
        {mine ? (
          <RankSlider
            label="Every skill at rank"
            value={sharedRank(build, skills)}
            max={highestRank(skills)}
            onChange={(n) => onChange({ ...build, ranks: ranksAt(skills, n) })}
            hint="Sets all of your skills to one rank. Use the − / + in the table to change one skill."
          />
        ) : (
          <RankSlider
            label="Compare every class at rank"
            value={build.compareRank ?? compareMax}
            min={1}
            max={compareMax}
            onChange={(n) => onChange({ ...build, compareRank: n >= compareMax ? null : n })}
            hint="Each skill is capped at its own max rank"
          />
        )}
        {mine && <PlanPoints data={data} build={build} target={target} goal="damage" onApply={(ranks) => onChange({ ...build, ranks })} />}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex gap-1" role="group" aria-label="Rank by">
          {METRICS.map((m) => (
            <Button key={m.id} active={sort.column === m.id} title={m.hint} onClick={() => setSort({ column: m.id, dir: "desc" })}>{m.label}</Button>
          ))}
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-3">
          <Toggle checked={showBasic} onChange={setShowBasic} label="Show basic attacks" />
          <Toggle checked={showUnusable} onChange={setShowUnusable} label="Show skills you can't use yet" />
          {!mine && hasWeaponChoice && <Toggle checked={everyWeapon} onChange={setEveryWeapon} label="Compare every weapon" />}
          <div className="flex gap-1" role="group" aria-label="Compare">
            <Button active={mine} onClick={() => setScope("build")}>My build</Button>
            <Button active={!mine} onClick={() => setScope("all")} title="Every class with its best weapon, at your level, gear and target">All classes</Button>
          </div>
        </div>
      </div>
      <p className="text-xs text-muted">
        {hint}. Click a column header to sort by it, and the arrow by a row's number to see it at every rank.
        {!mine && ` Every class uses ${build.compareRank === null ? "max ranks" : `rank ${build.compareRank}`} and ${everyWeapon && hasWeaponChoice ? "each weapon it can use" : "its best weapon"}, with your level, gear mode and target.`}
      </p>
      {mine ? (
        <DamageByRankChart data={data} rows={rows} metric={chartMetric(sort.column)} target={target} />
      ) : (
        <TopAttacksChart data={data} rows={visible} metric={chartMetric(sort.column)} />
      )}
      <RankTable rows={sorted} sort={sort} onSort={setSort} onRank={mine ? setRank : undefined} data={data} target={target} />
    </div>
  );
}

function buildRows(data: SkillData, character: Character, skills: Skill[], target: Target): RankedRow[] {
  const who = character.gameClass.name;
  return [basicAttackRow(character, data.constants, target), ...attackRows(character, skills, data.constants, target)].map((r) => ({ ...r, who, character }));
}

/** Each class at its best weapon (or every weapon with items), at the compare rank. Weapons with no items are skipped. */
function everyClassRows(data: SkillData, character: Character, target: Target, mode: WeaponMode): RankedRow[] {
  const ranks = character.build.compareRank === null ? {} : ranksAt(data.skills, character.build.compareRank);
  const build = { ...character.build, ranks, buffs: [] };
  return playableClasses(data).flatMap((gameClass) => {
    const weapons = mode === "every" ? availableWeapons(data, gameClass) : [bestWeapon(data, build, gameClass, target)];
    return weapons.flatMap((weapon) => {
      const other = resolveCharacter(data, { ...build, classKey: gameClass.entity.key, weapon });
      if (!other) return [];
      const who = weapon > 0 ? `${gameClass.name} · ${data.weaponName(weapon)}` : gameClass.name;
      const rows = [basicAttackRow(other, data.constants, target), ...attackRows(other, skillsFor(data, other.lineage), data.constants, target)];
      return rows.filter((r) => r.usable || r.note !== "Needs another weapon").map((r) => ({ ...r, key: `${who}:${r.key}`, who, character: other }));
    });
  });
}

/** Basic attack and each attack skill, colored by their place in the list (basic first), so colors never follow rank. */
function damageParts(rows: RankedRow[]): Part[] {
  return rows.flatMap((row, i): Part[] =>
    row.usable && (row.perCooldown ?? 0) > 0 ? [{ id: row.key, name: row.name, color: seriesColor(i), value: row.perCooldown ?? 0 }] : [],
  );
}

function Summary({ rows }: { rows: RankedRow[] }) {
  const usable = rows.filter((r) => r.usable && r.skill);
  const rotation = usable.reduce((total, r) => total + (r.perCooldown ?? 0), 0);
  const basic = rows.find((r) => !r.skill);
  const burst = Math.max(0, ...usable.map((r) => r.perCast));
  const nextBest = rows.filter((r) => r.learnable && r.skill && r.nextPoint?.perCooldown).sort((a, b) => (b.nextPoint?.perCooldown ?? 0) - (a.nextPoint?.perCooldown ?? 0))[0];
  const cards: [string, string, string][] = [
    ["Skills on cooldown", formatNumber(round(rotation)), "extra damage per second on top of basic attacks, casting every attack skill the moment it is ready"],
    ["Basic attack", formatNumber(round(basic?.perCooldown ?? 0)), "damage per second from the weapon's combo alone"],
    ["Biggest single cast", formatNumber(round(burst)), "best burst from one skill"],
    ["Best next point", nextBest ? `${nextBest.name} +${formatNumber(round(nextBest.nextPoint?.perCooldown ?? 0))}/s` : "Nothing left", "the rank that adds the most damage per second"],
  ];
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] gap-3">
      {cards.map(([label, value, hint]) => (
        <div key={label} className="rounded-lg border border-line bg-panel/60 px-3 py-2" title={hint}>
          <div className="text-[10px] tracking-wide text-muted uppercase">{label}</div>
          <div className="mt-0.5 truncate font-mono text-lg text-white">{value}</div>
          <div className="text-[11px] text-muted">{hint}</div>
        </div>
      ))}
    </div>
  );
}

const round = (value: number) => Math.round(value * 10) / 10;
