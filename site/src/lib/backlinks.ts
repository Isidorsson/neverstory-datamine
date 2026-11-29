// Reading a backlink's path ("entries[3].item"): which row of a list it points at, and what a quest does with an item.

/** The row a backlink points at inside `field`, e.g. 3 for "entries[3].item"; null when the path is elsewhere. */
export function indexIn(path: string, field: string): number | null {
  const match = new RegExp(`^${field}\\[(\\d+)\\]`).exec(path);
  return match ? Number(match[1]) : null;
}

/** reward and given hand the item to the player; objective asks the player to bring it. */
export type QuestUse = "reward" | "given" | "objective";

export function questUse(path: string): QuestUse | null {
  if (path.startsWith("rewards[")) return "reward";
  if (path.startsWith("startItems[")) return "given";
  if (path.startsWith("objectives[")) return "objective";
  return null;
}
