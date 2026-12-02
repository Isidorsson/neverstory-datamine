// An enemy's page: its stats where you fight it, the XP a kill gives you, its loot and where it lives.
import { killsToLevel, enemyKillXp, roomsWithEnemy, sideViewStats, xpCurve } from "../../lib/progression";
import { formatNumber } from "../../lib/format";
import type { Entity } from "../../lib/model";
import { clampInt } from "../../lib/skills/display";
import { useApp } from "../../ui/context";
import { usePersistentState } from "../../ui/hooks";
import { Section } from "../../ui/primitives";
import { INPUT } from "../skills/damageParts";
import { EntityLink } from "./links";
import { LootTableView } from "./LootTable";
import { entityOf, num, Stat, type SectionProps } from "./shared";

const OTHER_STATS = ["defense", "critChance", "xpMultiplier", "moveSpeed", "aggroRange", "respawnTime"] as const;
const isLevel = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value >= 1;

export function EnemySection({ entity }: SectionProps) {
  const { snapshot } = useApp();
  const table = entityOf(snapshot, entity.record.lootTable);
  const pets = (snapshot.types.get("PetDefinition") ?? []).filter((p) => p.record.monsterId === entity.record.id);
  const rooms = roomsWithEnemy(snapshot, entity);
  return (
    <>
      <StatsSection enemy={entity} />
      <XpSection enemy={entity} />
      {rooms.length > 0 && (
        <Section title="Found in" count={rooms.length}>
          <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-sm">{rooms.map((room) => <EntityLink key={room.key} entity={room} />)}</div>
        </Section>
      )}
      {table && (
        <Section title={`Loot · ${table.label}`}>
          <LootTableView table={table} />
        </Section>
      )}
      {pets.length > 0 && (
        <Section title="Pet">
          {pets.map((p) => <EntityLink key={p.key} entity={p} />)}
        </Section>
      )}
    </>
  );
}

function StatsSection({ enemy }: { enemy: Entity }) {
  const { snapshot } = useApp();
  const r = enemy.record;
  const side = sideViewStats(snapshot, enemy);
  const rescaled = side !== null && (side.health !== num(r.maxHealth) || side.damage !== num(r.attackDamage));
  const base = (value: unknown) => (rescaled ? { note: `base ${formatNumber(num(value))}` } : {});
  return (
    <Section title="Stats">
      <div className="grid grid-cols-[repeat(auto-fill,minmax(6.5rem,1fr))] gap-2">
        <Stat label="level" value={r.level} />
        <Stat label="maxHealth" value={side?.health ?? r.maxHealth} {...base(r.maxHealth)} />
        <Stat label="attackDamage" value={side?.damage ?? r.attackDamage} {...base(r.attackDamage)} />
        {OTHER_STATS.map((field) => <Stat key={field} label={field} value={r[field]} />)}
      </div>
      {rescaled && (
        <p className="mt-2 text-[11px] text-muted">
          Health and damage are the client's values for side-view rooms; base is the number in the game data. Online, the server sends the final health.
        </p>
      )}
    </Section>
  );
}

function XpSection({ enemy }: { enemy: Entity }) {
  const { snapshot, href } = useApp();
  const [stored, setLevel] = usePersistentState("playerLevel", Math.max(1, num(enemy.record.level)), isLevel);
  const curve = xpCurve(snapshot);
  if (!curve || num(enemy.record.xpMultiplier) <= 0) return null;
  const level = Math.min(stored, curve.maxLevel);
  const xp = enemyKillXp(curve, level, enemy);
  const kills = killsToLevel(curve, level, enemy);
  return (
    <Section
      title="XP per kill"
      actions={
        <label className="flex items-center gap-2 text-xs text-muted">
          Your level
          <input type="number" min={1} max={curve.maxLevel} value={level} onChange={(e) => setLevel(clampInt(e.target.value, 1, curve.maxLevel))} className={`${INPUT} w-16 text-right`} />
        </label>
      }
    >
      <p className="text-sm">
        {kills === null ? (
          `Level ${level} is the cap, so kills give no XP.`
        ) : (
          <>
            <span className="font-mono text-zinc-100">{formatNumber(xp)}</span> XP, so <span className="font-mono text-zinc-100">{formatNumber(kills)}</span> {kills === 1 ? "kill takes" : "kills take"} you from level {level} to {level + 1}.
          </>
        )}
      </p>
      <p className="mt-1 text-[11px] text-muted">
        From the client's offline formula; the server may award differently. <a href={href({ view: "leveling" })} className="text-sky-300 hover:underline">All levels</a>
      </p>
    </Section>
  );
}
