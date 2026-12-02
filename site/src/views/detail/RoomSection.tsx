// A room's page: who and what is there, where it leads, and the quests that bring you here.
import type { ReactNode } from "react";
import type { Entity } from "../../lib/model";
import { hasScenes, levelSpan, levelText, roomEnemies, roomExits, roomNpcs, roomQuests, sceneOfRoom, type QuestLink, type RoomQuest } from "../../lib/rooms";
import { useApp } from "../../ui/context";
import { Badge, Section } from "../../ui/primitives";
import { EntityLink } from "./links";
import { num, type SectionProps } from "./shared";

const LINK_TEXT: Record<QuestLink, string> = { starts: "starts here", targets: "targets here", ends: "ends here" };

export function RoomSection({ entity }: SectionProps) {
  return (
    <>
      <RoomPeople room={entity} />
      <RoomQuests room={entity} />
      <RoomExits room={entity} />
      <RoomScene room={entity} />
    </>
  );
}

function RoomPeople({ room }: { room: Entity }) {
  const { snapshot } = useApp();
  const enemies = roomEnemies(snapshot, room);
  const npcs = roomNpcs(snapshot, room);
  const span = levelSpan(enemies);
  return (
    <>
      {enemies.length > 0 && (
        <Section title="Enemies here" count={enemies.reduce((sum, e) => sum + e.count, 0)} actions={span && <Badge tone="info">{levelText(span)}</Badge>}>
          <ul className="space-y-1.5 text-sm">
            {enemies.map(({ enemy, count, levels }) => (
              <Row key={enemy.key} right={`${levelText(levels)} · ×${count}`}>
                <EntityLink entity={enemy} />
                {num(enemy.record.rank) > 0 && <Badge tone="accent">{snapshot.typeInfo.enumLabel("EnemyRank", num(enemy.record.rank))}</Badge>}
              </Row>
            ))}
          </ul>
        </Section>
      )}
      {npcs.length > 0 && (
        <Section title="NPCs here" count={npcs.length}>
          <ul className="space-y-1.5 text-sm">
            {npcs.map(({ npc, active }) => (
              <Row key={npc.key} right={String(npc.record.title ?? "")}>
                <EntityLink entity={npc} />
                {!active && <Badge tone="bad" title="Switched off when the room loads">inactive</Badge>}
              </Row>
            ))}
          </ul>
        </Section>
      )}
      {!hasScenes(snapshot) && enemies.length + npcs.length > 0 && (
        <p className="px-5 pb-3 text-[11px] text-muted">
          This snapshot has no scenes: enemies come from the region map, where one marker can cover several rooms, and NPCs from their home room.
        </p>
      )}
    </>
  );
}

function RoomQuests({ room }: { room: Entity }) {
  const { snapshot } = useApp();
  const quests = roomQuests(snapshot, room);
  if (!quests.length) return null;
  return (
    <Section title="Quests" count={quests.length}>
      <ul className="space-y-1.5 text-sm">{quests.map((q) => <QuestRow key={q.quest.key} {...q} />)}</ul>
    </Section>
  );
}

function QuestRow({ quest, links }: RoomQuest) {
  return (
    <Row right={`Lv ${num(quest.record.requiredLevel)}+`}>
      <EntityLink entity={quest} />
      {links.map((link) => <Badge key={link}>{LINK_TEXT[link]}</Badge>)}
    </Row>
  );
}

function RoomExits({ room }: { room: Entity }) {
  const { snapshot } = useApp();
  const exits = roomExits(snapshot, room);
  if (!exits.length) return null;
  return (
    <Section title="Leads to" count={exits.length}>
      <ul className="space-y-1.5 text-sm">
        {exits.map((exit, i) => {
          const span = levelSpan(roomEnemies(snapshot, exit.room));
          return (
            <Row key={i} right={span ? levelText(span) : hasScenes(snapshot) ? "no enemies" : ""}>
              <EntityLink entity={exit.room} />
            </Row>
          );
        })}
      </ul>
    </Section>
  );
}

function RoomScene({ room }: { room: Entity }) {
  const { snapshot, href } = useApp();
  const scene = sceneOfRoom(snapshot, room);
  if (!scene) return null;
  return (
    <Section title="Scene">
      <a href={href({ view: "scenes", scene: scene.scene })} className="text-sm text-sky-300 hover:underline">
        Open {scene.scene.replace(/_/g, " ")} ({scene.placed.length} placed objects)
      </a>
    </Section>
  );
}

function Row({ children, right }: { children: ReactNode; right: string }) {
  return (
    <li className="flex items-center gap-2">
      {children}
      <span className="ml-auto shrink-0 font-mono text-xs text-muted">{right}</span>
    </li>
  );
}
