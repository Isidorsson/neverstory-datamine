// Sidebar structure and per-type defaults. Types not listed here still show under "Other data".
import type { AssetFolder } from "./model";
import { ITEM_TYPES } from "./prices";
import type { Route } from "./router";

export type ViewId = "overview" | "scenes" | "worldmap" | "gallery" | "changelog" | "skills" | "damage" | "leveling" | "enchanting" | "quests";

export type NavItem =
  | { kind: "type"; type: string; title: string }
  | { kind: "view"; view: ViewId; title: string; folder?: AssetFolder };

export type NavGroup = { title: string; items: NavItem[] };

const type = (typeName: string, title: string): NavItem => ({ kind: "type", type: typeName, title });
const view = (viewId: ViewId, title: string, folder?: AssetFolder): NavItem =>
  folder ? { kind: "view", view: viewId, title, folder } : { kind: "view", view: viewId, title };

export const NAV_GROUPS: NavGroup[] = [
  { title: "Start", items: [view("overview", "Overview"), view("changelog", "Changelog")] },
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
      view("damage", "Skill damage"),
      view("leveling", "Leveling"),
      view("enchanting", "Enchanting"),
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
    items: [type("QuestDefinition", "Quests"), view("quests", "Quest chains"), type("DialogueDefinition", "Dialogue"), type("TitleDefinition", "Titles")],
  },
  {
    title: "Art & files",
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
    case "changelog":
      return { view: "changelog" };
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
    "stats.critChance", "price", "@sellPrice", "cosmetic",
  ],
  ItemDefinition: ["@icon", "@label", "category", "rarity", "maxStack", "price", "@sellPrice"],
  ConsumableDefinition: ["@icon", "@label", "healFlat", "manaFlat", "cooldown", "channelSeconds", "price", "@sellPrice"],
  PetDefinition: ["@icon", "@label", "rarity", "monsterName", "monsterSize", "price", "@sellPrice"],
  ShopDefinition: ["@label", "id", "items#"],
  LootTable: ["@label", "goldChance", "goldMin", "goldMax", "entries#", "guaranteedGear", "bossUniqueChance"],
  EnemyDefinition: [
    "@icon", "@label", "level", "rank", "role", "maxHealth", "attackDamage", "defense", "critChance",
    "xpMultiplier", "moveSpeed", "aggroRange", "respawnTime", "lootTable",
  ],
  SkillDefinition: [
    "@icon", "@label", "requiredClass", "requiredLevel", "effect", "cooldown", "manaCost", "damagePercent",
    "damage", "hits", "reach", "maxRank",
  ],
  StatusEffectDefinition: [
    "@icon", "@label", "duration", "attackPercent", "defensePercent", "moveSpeedPercent", "critPercent",
    "dodgePercent", "healthPerSecond", "expPercent",
  ],
  ClassDefinition: ["@icon", "@label", "parent", "requiredLevel", "mentor", "advancementQuest", "weapons#"],
  RoomDefinition: ["@label", "id", "scenePath", "safe", "indoor", "partyDungeon", "exits#"],
  NpcDefinition: ["@icon", "@label", "title", "homeRoom", "services", "shop", "dialogue", "inRealm"],
  QuestDefinition: [
    "@label", "category", "location", "requiredLevel", "contentLevel", "giver", "repeatable", "prerequisites#", "objectives#", "rewards#",
  ],
  DialogueDefinition: ["@label", "id", "nodes#"],
  TitleDefinition: ["@icon", "@label", "region", "board"],
};

const NO_FIELDS: ReadonlySet<string> = new Set();
// No client code reads sellValue: merchants pay the price-derived ItemDefinition.SellPrice (lib/prices.ts).
const ITEM_UNUSED_FIELDS: ReadonlySet<string> = new Set(["sellValue"]);
// SkillEffect: Strike 1 and Shot 6 attack; every other skill carries Unity's unused defaults (damage 30, reach 2.2).
const SKILL_STRIKE = 1;
const SKILL_SHOT = 6;
const SKILL_SWEEP_FIELDS = ["reach", "arc"];
const SKILL_NON_ATTACK_FIELDS = new Set(["damage", "damagePercent", "damageType", "hits", "maxTargets", ...SKILL_SWEEP_FIELDS]);
const SKILL_SHOT_FIELDS = new Set(SKILL_SWEEP_FIELDS);

/** Fields a record's own kind ignores, so tables leave them blank instead of showing unused defaults. */
export function ignoredFields(type: string, record: Record<string, unknown>): ReadonlySet<string> {
  if (ITEM_TYPES.has(type)) return ITEM_UNUSED_FIELDS;
  if (type !== "SkillDefinition") return NO_FIELDS;
  if (record.effect === SKILL_STRIKE) return NO_FIELDS;
  return record.effect === SKILL_SHOT ? SKILL_SHOT_FIELDS : SKILL_NON_ATTACK_FIELDS;
}
