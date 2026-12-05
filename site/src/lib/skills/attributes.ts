// Attribute points (Strength, Dexterity, Intelligence, Vitality) and the stats they add.
// The realm grants and applies them (OnlineSession.Attributes); the client only shows the effect of each point,
// in InventoryWindow.Preview, and that preview is what this mirrors.
import { EMPTY_STATS, type StatBlock } from "./formulas";

export type Attribute = "str" | "dex" | "int" | "vit";
export type Attributes = Record<Attribute, number>;

export const ATTRIBUTES: { id: Attribute; label: string; effect: string }[] = [
  { id: "str", label: "Strength", effect: "+1 melee power" },
  { id: "dex", label: "Dexterity", effect: "+1 ranged power" },
  { id: "int", label: "Intelligence", effect: "+1 magic power" },
  { id: "vit", label: "Vitality", effect: "+10 max HP, +1 defense per 2 points" },
];

export const NO_ATTRIBUTES: Attributes = { str: 0, dex: 0, int: 0, vit: 0 };

const HP_PER_VITALITY = 10;
const VITALITY_PER_DEFENSE = 2;

export function attributeStats(a: Attributes): StatBlock {
  return {
    ...EMPTY_STATS,
    meleePower: a.str,
    rangedPower: a.dex,
    spellPower: a.int,
    health: a.vit * HP_PER_VITALITY,
    defense: Math.floor(a.vit / VITALITY_PER_DEFENSE),
  };
}

export const attributeTotal = (a: Attributes): number => a.str + a.dex + a.int + a.vit;
