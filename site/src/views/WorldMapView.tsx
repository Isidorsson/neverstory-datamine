// The region map artwork with rooms, routes and area names from RegionMapDefinition.
import { useState } from "react";
import { readPath } from "../lib/columns";
import { enemyNamed, levelRange, parseMapMonster, type MapMonster } from "../lib/mapMonsters";
import type { Entity } from "../lib/model";
import { records } from "../lib/records";
import { parseRef } from "../lib/refs";
import { useApp } from "../ui/context";
import { Badge, EmptyState, Section } from "../ui/primitives";
import { EntityLink } from "./detail/links";

type Point = { x: number; y: number };
type MapRoom = { room: string; position: Point; people: { name: string; role: string }[]; monsters: MapMonster[]; caveEntrance: number };

const asPoint = (value: unknown): Point => ({ x: Number(readPath(value, "x") ?? 0), y: Number(readPath(value, "y") ?? 0) });

export function WorldMapView() {
  const { snapshot } = useApp();
  const maps = snapshot.types.get("RegionMapDefinition") ?? [];
  const [index, setIndex] = useState(0);
  const map = maps[index];
  if (!map) return <EmptyState title="No region map in this snapshot" />;
  return (
    <div className="flex h-full min-h-0 flex-col">
      {maps.length > 1 && (
        <div className="tab-list px-2" role="tablist" aria-label="Maps">
          {maps.map((m, i) => (
            <button key={m.key} type="button" role="tab" aria-selected={i === index} onClick={() => setIndex(i)} className="tab">{m.label}</button>
          ))}
        </div>
      )}
      <RegionMap key={map.key} map={map} />
    </div>
  );
}

function RegionMap({ map }: { map: Entity }) {
  const { snapshot } = useApp();
  const [selected, setSelected] = useState<string | null>(null);
  const artwork = parseRef(map.record.artwork);
  const image = artwork ? snapshot.assets.url(artwork.kind, artwork.name) : null;
  const size = asPoint(map.record.referenceSize);
  const width = size.x || 1600;
  const height = size.y || 900;
  const rooms: MapRoom[] = records(map.record.rooms).map((r) => ({
    room: String(r.room ?? ""),
    position: asPoint(r.position),
    people: records(r.people).map((p) => ({ name: String(p.name ?? ""), role: String(p.role ?? "") })),
    monsters: (Array.isArray(r.monsters) ? r.monsters : []).flatMap((m) => parseMapMonster(m) ?? []),
    caveEntrance: Number(r.caveEntrance ?? 0),
  }));
  const roomEntity = (ref: string) => {
    const parsed = parseRef(ref);
    return parsed ? snapshot.byKey.get(parsed.name) : undefined;
  };
  const roomsById = new Map(rooms.map((r) => [String(roomEntity(r.room)?.record.id ?? ""), r]));
  const active = rooms.find((r) => r.room === selected);
  const activeEntity = active ? roomEntity(active.room) : undefined;
  return (
    <div className="flex min-h-0 flex-1">
      <div className="relative min-w-0 flex-1 overflow-auto bg-void p-4">
        <div className="relative mx-auto" style={{ aspectRatio: `${width} / ${height}`, maxWidth: `min(100%, ${width}px)` }}>
          {image && <img src={image} alt={map.label} className="absolute inset-0 h-full w-full rounded-lg object-contain" />}
          <svg viewBox={`0 0 ${width} ${height}`} className="absolute inset-0 h-full w-full">
            {records(map.record.routes).map((route, i) => {
              const from = roomsById.get(String(route.from));
              const to = roomsById.get(String(route.to));
              const points = [from?.position, ...records(route.points).map(asPoint), to?.position].filter((p): p is Point => !!p);
              return <polyline key={i} points={points.map((p) => `${p.x * width},${p.y * height}`).join(" ")} fill="none" className="stroke-accent" strokeOpacity={0.55} strokeWidth={3} strokeDasharray="8 6" />;
            })}
            {records(map.record.areas).map((area, i) => {
              const p = asPoint(area.position);
              return (
                <text key={i} x={p.x * width} y={p.y * height} textAnchor="middle" fontSize={26} className="pointer-events-none fill-white/80 font-semibold tracking-widest uppercase" paintOrder="stroke" stroke="#000" strokeWidth={5} strokeOpacity={0.6}>
                  {String(area.name ?? "")}
                </text>
              );
            })}
            {rooms.map((room) => {
              const entity = roomEntity(room.room);
              const isActive = room.room === selected;
              return (
                <g key={room.room} transform={`translate(${room.position.x * width} ${room.position.y * height})`} onClick={() => setSelected(room.room)} className="cursor-pointer">
                  <title>{entity?.label ?? room.room}</title>
                  <circle r={isActive ? 16 : 11} className={isActive ? "fill-accent stroke-accent" : "fill-void stroke-accent"} strokeWidth={4} />
                  <text y={-20} textAnchor="middle" fontSize={20} className="fill-white font-medium" paintOrder="stroke" stroke="#000" strokeWidth={5}>
                    {entity?.label ?? ""}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>
      <aside className="w-80 shrink-0 overflow-y-auto border-l border-line bg-panel/40">
        {active ? (
          <>
            <div className="px-5 pt-5 pb-3">
              <h2 className="text-lg font-semibold text-white">{activeEntity?.label ?? active.room}</h2>
              {activeEntity && <EntityLink entity={activeEntity} />}
              {active.caveEntrance > 0 && <Badge>cave entrance</Badge>}
            </div>
            <MapRoomDetails room={active} entity={activeEntity} />
          </>
        ) : (
          <EmptyState title={map.label}>Click a room marker to see who and what is there.</EmptyState>
        )}
      </aside>
    </div>
  );
}

function MapRoomDetails({ room, entity }: { room: MapRoom; entity: Entity | undefined }) {
  const { snapshot, href } = useApp();
  const scene = entity ? snapshot.scenes.find((s) => s.unity_path === entity.record.scenePath) : undefined;
  return (
    <>
      {room.people.length > 0 && (
        <Section title="People" count={room.people.length}>
          <ul className="space-y-1 text-sm">
            {room.people.map((person) => (
              <li key={person.name} className="flex justify-between"><span>{person.name}</span><span className="text-muted">{person.role}</span></li>
            ))}
          </ul>
        </Section>
      )}
      {room.monsters.length > 0 && (
        <Section title="Monsters" count={room.monsters.length}>
          <ul className="space-y-1 text-sm">
            {room.monsters.map((monster, i) => {
              const enemy = enemyNamed(snapshot.types.get("EnemyDefinition") ?? [], monster.name);
              return (
                <li key={i} className="flex items-center gap-2">
                  {enemy ? <EntityLink entity={enemy} /> : <span className="text-zinc-200">{monster.name}</span>}
                  {monster.boss && <Badge tone="accent">boss</Badge>}
                  <span className="ml-auto font-mono text-xs text-muted">{levelRange(monster)} · ×{monster.count}</span>
                </li>
              );
            })}
          </ul>
        </Section>
      )}
      {scene && (
        <Section title="Scene">
          <a href={href({ view: "scenes", scene: scene.scene })} className="text-sm text-sky-300 hover:underline">Open {scene.scene.replace(/_/g, " ")}</a>
        </Section>
      )}
    </>
  );
}
