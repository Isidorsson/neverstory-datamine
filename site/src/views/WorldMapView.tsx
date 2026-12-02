// The region map artwork with rooms, routes and area names from RegionMapDefinition.
import { useState } from "react";
import { readPath } from "../lib/columns";
import { AREA_FONT, labelOffsets, MARKER_FONT, type MapLabel } from "../lib/mapLabels";
import { enemyNamed, levelRange, markerMonsters, monsterSpan, type MapMonster } from "../lib/mapMonsters";
import type { Entity } from "../lib/model";
import { records } from "../lib/records";
import { parseRef } from "../lib/refs";
import { levelText, type LevelRange } from "../lib/rooms";
import { useApp } from "../ui/context";
import { Badge, Button, cx, EmptyState, Section } from "../ui/primitives";
import { EntityLink } from "./detail/links";

/** Narrower than this and the marker labels are too small to read, so the map scrolls instead. */
const MIN_MAP_WIDTH = "60rem";
const ZOOMS = [1, 1.5, 2, 3] as const;

type Point = { x: number; y: number };
type MapRoom = { room: string; position: Point; people: { name: string; role: string }[]; monsters: MapMonster[]; caveEntrance: number };

/** The level range is the marker's own, so it covers every room the marker stands for. */
type ListedRoom = { id: string; entity: Entity; span: LevelRange | null };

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
  const [zoom, setZoom] = useState(0);
  const artwork = parseRef(map.record.artwork);
  const image = artwork ? snapshot.assets.url(artwork.kind, artwork.name) : null;
  const size = asPoint(map.record.referenceSize);
  const width = size.x || 1600;
  const height = size.y || 900;
  const rooms: MapRoom[] = records(map.record.rooms).map((r) => ({
    room: String(r.room ?? ""),
    position: asPoint(r.position),
    people: records(r.people).map((p) => ({ name: String(p.name ?? ""), role: String(p.role ?? "") })),
    monsters: markerMonsters(r),
    caveEntrance: Number(r.caveEntrance ?? 0),
  }));
  const roomEntity = (ref: string) => {
    const parsed = parseRef(ref);
    return parsed ? snapshot.byKey.get(parsed.name) : undefined;
  };
  const roomsById = new Map(rooms.map((r) => [String(roomEntity(r.room)?.record.id ?? ""), r]));
  const listed = rooms.flatMap((r) => {
    const entity = roomEntity(r.room);
    return entity ? [{ id: r.room, entity, span: monsterSpan(r.monsters) }] : [];
  });
  const labelAt = (at: Point, text: string): MapLabel => ({ x: at.x * width, y: at.y * height, text });
  const areas = records(map.record.areas).map((area) => labelAt(asPoint(area.position), String(area.name ?? "")));
  const offsets = labelOffsets(rooms.map((r) => labelAt(r.position, roomEntity(r.room)?.label ?? "")), areas);
  const active = rooms.find((r) => r.room === selected);
  const activeEntity = active ? roomEntity(active.room) : undefined;
  return (
    <div className="flex min-h-0 flex-1 flex-col md:flex-row">
      <div className="relative flex min-h-64 min-w-0 flex-1 flex-col bg-void">
        <div className="absolute top-3 right-3 z-10 flex gap-1" role="group" aria-label="Zoom">
          <Button onClick={() => setZoom(zoom - 1)} disabled={zoom === 0} title="Zoom out" className="w-7 bg-panel px-0">−</Button>
          <Button onClick={() => setZoom(zoom + 1)} disabled={zoom === ZOOMS.length - 1} title="Zoom in" className="w-7 bg-panel px-0">+</Button>
        </div>
        <div className="flex min-h-0 flex-1 overflow-auto p-4">
          <div className="relative m-auto shrink-0" style={{ aspectRatio: `${width} / ${height}`, width: `calc(max(100%, ${MIN_MAP_WIDTH}) * ${ZOOMS[zoom] ?? 1})` }}>
            {image && <img src={image} alt={map.label} className="absolute inset-0 h-full w-full rounded-lg object-contain" />}
            <svg viewBox={`0 0 ${width} ${height}`} className="absolute inset-0 h-full w-full">
              {records(map.record.routes).map((route, i) => {
                const from = roomsById.get(String(route.from));
                const to = roomsById.get(String(route.to));
                const points = [from?.position, ...records(route.points).map(asPoint), to?.position].filter((p): p is Point => !!p);
                return <polyline key={i} points={points.map((p) => `${p.x * width},${p.y * height}`).join(" ")} fill="none" className="stroke-accent" strokeOpacity={0.55} strokeWidth={3} strokeDasharray="8 6" />;
              })}
              {areas.map((area, i) => (
                <text key={i} x={area.x} y={area.y} textAnchor="middle" fontSize={AREA_FONT} className="pointer-events-none fill-white/80 font-semibold tracking-widest uppercase" paintOrder="stroke" stroke="#000" strokeWidth={5} strokeOpacity={0.6}>
                  {area.text}
                </text>
              ))}
              {rooms.map((room, i) => {
                const entity = roomEntity(room.room);
                const isActive = room.room === selected;
                return (
                  <g key={room.room} transform={`translate(${room.position.x * width} ${room.position.y * height})`} onClick={() => setSelected(room.room)}
                    role="button"
                    tabIndex={0}
                    aria-label={entity?.label ?? room.room}
                    aria-pressed={isActive}
                    onKeyDown={(e) => {
                      if (e.key !== "Enter" && e.key !== " ") return;
                      e.preventDefault();
                      setSelected(room.room);
                    }}
                    className="cursor-pointer"
                  >
                    <title>{entity?.label ?? room.room}</title>
                    <circle r={isActive ? 16 : 11} className={isActive ? "fill-accent stroke-accent" : "fill-void stroke-accent"} strokeWidth={4} />
                    <text y={offsets[i]} textAnchor="middle" fontSize={MARKER_FONT} className="fill-white font-medium" paintOrder="stroke" stroke="#000" strokeWidth={5}>
                      {entity?.label ?? ""}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>
      </div>
      <aside className="overflow-y-auto border-line bg-panel/40 max-md:max-h-1/2 max-md:border-t md:w-80 md:shrink-0 md:border-l">
        {active ? (
          <>
            <div className="px-5 pt-5 pb-3">
              <button type="button" onClick={() => setSelected(null)} className="mb-2 text-xs text-sky-300 hover:underline">← All rooms</button>
              <h2 className="text-lg font-semibold text-white">{activeEntity?.label ?? active.room}</h2>
              {activeEntity && <EntityLink entity={activeEntity} />}
              {active.caveEntrance > 0 && <Badge>cave entrance</Badge>}
            </div>
            <MapRoomDetails room={active} entity={activeEntity} />
          </>
        ) : (
          <RoomList title={map.label} rooms={listed} onPick={setSelected} />
        )}
      </aside>
    </div>
  );
}

function RoomList({ title, rooms, onPick }: { title: string; rooms: ListedRoom[]; onPick: (id: string) => void }) {
  const listed = rooms.toSorted((a, b) => (a.span?.min ?? 0) - (b.span?.min ?? 0) || a.entity.label.localeCompare(b.entity.label));
  return (
    <Section title={title} count={listed.length}>
      <ul className="-mx-2 text-sm">
        {listed.map(({ id, entity, span }) => (
          <li key={id}>
            <button type="button" onClick={() => onPick(id)} className="flex w-full items-center gap-2 rounded px-2 py-1 text-left hover:bg-raised">
              <span className="flex-1 truncate text-zinc-200">{entity.label}</span>
              <span className={cx("shrink-0 font-mono text-xs", span ? "text-muted" : "text-subtle")}>{span ? levelText(span) : "no enemies"}</span>
            </button>
          </li>
        ))}
      </ul>
    </Section>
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
