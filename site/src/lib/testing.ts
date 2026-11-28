// Small fixtures shared by the unit tests.
import { toEntity, type Entity } from "./model";
import type { TypeSchema, VersionEntry } from "./schemas";
import { TypeInfo } from "./typeinfo";

export const SCHEMA: TypeSchema = {
  enums: {
    EquipmentSlot: { flags: false, values: { "0": "Hair", "6": "MainHand" } },
    NpcServices: { flags: true, values: { "0": "None", "1": "Bank", "2": "Shop", "4": "Enchant" } },
  },
  classes: {
    ItemDefinition: { base: "ScriptableObject", fields: { price: { type: "int" }, unique: { type: "bool" } } },
    EquipmentDefinition: {
      base: "ItemDefinition",
      fields: { slot: { type: "EquipmentSlot", tooltip: "Where it goes" }, stats: { type: "StatBlock" } },
    },
    StatBlock: { base: null, fields: { critChance: { type: "float" }, defense: { type: "int" } } },
    NpcDefinition: { base: "ScriptableObject", fields: { services: { type: "NpcServices" }, shop: { type: "ShopDefinition" } } },
    ShopDefinition: { base: "ScriptableObject", fields: { items: { type: "ShopEntry[]" } } },
    ShopEntry: { base: null, fields: { item: { type: "ItemDefinition" }, price: { type: "int" } } },
  },
};

export const typeInfo = new TypeInfo(SCHEMA);

export function gear(name: string, slot: number, defense: number, critChance: number, extra: Record<string, unknown> = {}): Entity {
  return toEntity("EquipmentDefinition", {
    m_Name: name,
    displayName: name.replace(/^EQ_/, "").replace(/_/g, " "),
    slot,
    price: defense * 10,
    unique: 0,
    icon: `Sprite:ICO_${name}`,
    stats: { critChance, defense },
    entries: [],
    ...extra,
  });
}

export function versionEntry(version: string): VersionEntry {
  return { version, hasSchema: false, hasScenes: false, dataTypes: [], assetFolders: [], manifest: {} };
}
