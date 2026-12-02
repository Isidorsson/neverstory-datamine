// How quests follow from each other: what one needs done first, what it opens up, and the chains that makes.
import type { Entity, Snapshot } from "./model";
import { parseRef } from "./refs";

type World = Pick<Snapshot, "byKey" | "types">;

/** A quest with the quests that follow from it. alsoNeeds: prerequisites other than the one it hangs under. */
export type QuestNode = { quest: Entity; alsoNeeds: Entity[]; next: QuestNode[] };

export function questRequires(world: World, quest: Entity): Entity[] {
  const refs = Array.isArray(quest.record.prerequisites) ? quest.record.prerequisites : [];
  return refs.flatMap((ref) => world.byKey.get(parseRef(ref)?.name ?? "") ?? []).filter((q) => q.type === "QuestDefinition");
}

export function questUnlocks(world: World, quest: Entity): Entity[] {
  return allQuests(world).filter((q) => questRequires(world, q).includes(quest)).sort(byLevel);
}

/** Every quest once, as trees: each hangs under the prerequisite furthest down its own chain. */
export function questChains(world: World): QuestNode[] {
  const quests = allQuests(world);
  const requires = new Map(quests.map((q) => [q, questRequires(world, q)]));
  const depth = depths(requires);
  const children = new Map<Entity | null, Entity[]>();
  const parents = new Map<Entity, Entity | null>();
  for (const quest of quests) {
    const parent = deepest((requires.get(quest) ?? []).filter((r) => rank(depth, r) < rank(depth, quest)), depth);
    parents.set(quest, parent);
    children.set(parent, [...(children.get(parent) ?? []), quest]);
  }
  const node = (quest: Entity): QuestNode => ({
    quest,
    alsoNeeds: (requires.get(quest) ?? []).filter((r) => r !== parents.get(quest)),
    next: (children.get(quest) ?? []).sort(byLevel).map(node),
  });
  return (children.get(null) ?? []).sort(byLevel).map(node);
}

/** The quest and those after it for as long as exactly one follows. */
export function chainRun(node: QuestNode): QuestNode[] {
  const [only, ...others] = node.next;
  return only && !others.length ? [node, ...chainRun(only)] : [node];
}

export function chainSize(node: QuestNode): number {
  return 1 + node.next.reduce((sum, child) => sum + chainSize(child), 0);
}

const requiredLevel = (quest: Entity) => (typeof quest.record.requiredLevel === "number" ? quest.record.requiredLevel : 0);
const byLevel = (a: Entity, b: Entity) => requiredLevel(a) - requiredLevel(b) || a.label.localeCompare(b.label);
const allQuests = (world: World) => world.types.get("QuestDefinition") ?? [];
const rank = (depth: Map<Entity, number>, quest: Entity) => depth.get(quest) ?? 0;

function deepest(quests: Entity[], depth: Map<Entity, number>): Entity | null {
  return quests.reduce<Entity | null>((best, q) => (best === null || rank(depth, q) > rank(depth, best) ? q : best), null);
}

/** Longest way down from a quest with no prerequisites. A quest inside a loop counts the loop's edge as 0. */
function depths(requires: Map<Entity, Entity[]>): Map<Entity, number> {
  const depth = new Map<Entity, number>();
  const visiting = new Set<Entity>();
  const visit = (quest: Entity): number => {
    const known = depth.get(quest);
    if (known !== undefined) return known;
    if (visiting.has(quest)) return 0;
    visiting.add(quest);
    const value = Math.max(-1, ...(requires.get(quest) ?? []).map(visit)) + 1;
    visiting.delete(quest);
    depth.set(quest, value);
    return value;
  };
  for (const quest of requires.keys()) visit(quest);
  return depth;
}
