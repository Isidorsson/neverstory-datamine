// Sidebar structure and per-type defaults. Types not listed here still show under "Other data".
import type { AssetFolder } from "./model";
import type { Route } from "./router";

export type ViewId = "overview" | "scenes" | "worldmap" | "gallery" | "patchnotes" | "skills";

export type NavItem =
  | { kind: "type"; type: string; title: string }
  | { kind: "view"; view: ViewId; title: string; folder?: AssetFolder };

export type NavGroup = { title: string; items: NavItem[] };

const type = (typeName: string, title: string): NavItem => ({ kind: "type", type: typeName, title });
const view = (viewId: ViewId, title: string, folder?: AssetFolder): NavItem =>
  folder ? { kind: "view", view: viewId, title, folder } : { kind: "view", view: viewId, title };

export const NAV_GROUPS: NavGroup[] = [
  { title: "Start", items: [view("overview", "Overview"), view("patchnotes", "Patch notes")] },
  {
    title: "Items",
    items: [
      type("EquipmentDefinition", "Equipment"),
      type("ItemDefinition", "Items"),
      type("ConsumableDefinition", "Consumables"),
      type("PetDefinition", "Pets"),
      type("ShopDefinition", "Shops"),
      type("LootTable", "Loot tables"),
    ],
  },
  {
    title: "Combat",
    items: [
      view("skills", "Skill planner"),
      type("EnemyDefinition", "Enemies"),
      type("SkillDefinition", "Skills"),
      type("StatusEffectDefinition", "Effects"),
      type("ClassDefinition", "Classes"),
    ],
  },
  {
    title: "World",
    items: [
      view("worldmap", "World map"),
      view("scenes", "Scenes"),
      type("RoomDefinition", "Rooms"),
      type("NpcDefinition", "NPCs"),
    ],
  },
  {
    title: "Story",
    items: [type("QuestDefinition", "Quests"), type("DialogueDefinition", "Dialogue"), type("TitleDefinition", "Titles")],
  },
  {
    title: "Media",
    items: [
      view("gallery", "Sprites", "sprites"),
      view("gallery", "Textures", "textures"),
      view("gallery", "Meshes", "meshes"),
      view("gallery", "Fonts", "fonts"),
      view("gallery", "Text files", "text"),
    ],
  },
];

export function navRoute(item: NavItem): Route {
  if (item.kind === "type") return { view: "type", type: item.type };
  switch (item.view) {
    case "gallery":
      return { view: "gallery", folder: item.folder ?? "sprites" };
    case "patchnotes":
      return { view: "patchnotes" };
    case "skills":
      return { view: "skills", build: "" };
    default:
      return { view: item.view };
  }
}

export const LISTED_TYPES = new Set(
  NAV_GROUPS.flatMap((group) => group.items.flatMap((item) => (item.kind === "type" ? [item.type] : []))),
);

export function typeTitle(typeName: string): string {
  for (const group of NAV_GROUPS) {
    for (const item of group.items) if (item.kind === "type" && item.type === typeName) return item.title;
  }
  return typeName.replace(/Definition$/, "").replace(/([a-z])([A-Z])/g, "$1 $2");
}

/** Default visible columns per type; "@icon" and "@label" are the entity icon and display name. */
export const DEFAULT_COLUMNS: Record<string, string[]> = {
  EquipmentDefinition: [
    "@icon", "@label", "slot", "weaponType", "rarity", "requiredLevel", "classId", "stats.health",
    "stats.attackPower", "stats.meleePower", "stats.rangedPower", "stats.spellPower", "stats.defense",
    "stats.critChance", "price", "cosmetic",
  ],
  ItemDefinition: ["@icon", "@label", "category", "rarity", "maxStack", "price", "sellValue"],
  ConsumableDefinition: ["@icon", "@label", "healFlat", "manaFlat", "cooldown", "channelSeconds", "price", "sellValue"],
  PetDefinition: ["@icon", "@label", "rarity", "monsterName", "monsterSize", "price"],
  ShopDefinition: ["@label", "id", "items#"],
  LootTable: ["@label", "goldChance", "goldMin", "goldMax", "entries#", "guaranteedGear", "bossUniqueChance"],
  EnemyDefinition: [
    "@icon", "@label", "level", "rank", "role", "maxHealth", "attackDamage", "defense", "critChance",
    "xpMultiplier", "moveSpeed", "aggroRange", "respawnTime", "lootTable",
  ],
  SkillDefinition: [
    "@icon", "@label", "requiredClass", "requiredLevel", "effect", "cooldown", "manaCost", "damage",
    "damagePercent", "hits", "reach", "maxRank",
  ],
  StatusEffectDefinition: [
    "@icon", "@label", "duration", "attackPercent", "defensePercent", "moveSpeedPercent", "critPercent",
    "dodgePercent", "healthPerSecond", "expPercent",
  ],
  ClassDefinition: ["@icon", "@label", "parent", "requiredLevel", "mentor", "advancementQuest", "weapons#"],
  RoomDefinition: ["@label", "id", "scenePath", "safe", "indoor", "partyDungeon", "exits#", "spawns#"],
  NpcDefinition: ["@icon", "@label", "title", "homeRoom", "services", "shop", "dialogue", "inRealm"],
  QuestDefinition: [
    "@label", "category", "location", "requiredLevel", "contentLevel", "giver", "repeatable", "objectives#", "rewards#",
  ],
  DialogueDefinition: ["@label", "id", "nodes#"],
  TitleDefinition: ["@icon", "@label", "region", "board"],
};
