// A planner build: who you are, what you spent points on, and what you are fighting. Round-trips through the URL.
import { ATTRIBUTES, NO_ATTRIBUTES, type Attributes } from "./attributes";

export type GearMode = "none" | "best";

export type Build = {
  classKey: string;
  level: number;
  /** WeaponType value; -1 means the class's first weapon. */
  weapon: number;
  /** Skill id -> rank. Missing or 0 means not learned. */
  ranks: Record<string, number>;
  /** Attribute points placed. */
  attributes: Attributes;
  gear: GearMode;
  /** Enemy key whose defense mitigates hits, or null for no armor. */
  target: string | null;
  /** Enemies standing in an area attack's reach. */
  targets: number;
  /** Skill ids of buffs counted as active. Internal: goalScore sets it to weigh each buff by its uptime; not in the URL. */
  buffs: string[];
  /** Apply the tooltip's +8% per rank to damage and buffs (the client does not; the server is not confirmed to). */
  rankPower: boolean;
  /** Side-view rooms: skills deal a % of the weapon's base damage. Off: the flat damage value. */
  belt: boolean;
  /** Seconds of one fight: the full mana pool plus in-combat regen pays for skills over this long. */
  fight: number;
};

export const MAX_TARGETS = 8;
export const FIGHT_LENGTHS = [30, 60, 120, 300] as const;

/** level is a placeholder: parseBuild puts the client's level cap there. */
export const DEFAULT_BUILD: Build = {
  classKey: "",
  level: 1,
  weapon: -1,
  ranks: {},
  attributes: NO_ATTRIBUTES,
  gear: "best",
  target: null,
  targets: 1,
  buffs: [],
  rankPower: true,
  belt: true,
  fight: 60,
};

/** maxLevel: the level cap of the client the build is for, and the default level. */
export function parseBuild(query: string, maxLevel: number): Build {
  const p = new URLSearchParams(query);
  return {
    classKey: p.get("c") ?? DEFAULT_BUILD.classKey,
    level: intIn(p.get("l"), 1, maxLevel, maxLevel),
    weapon: intIn(p.get("w"), -1, 99, DEFAULT_BUILD.weapon),
    ranks: parseRanks(p.get("r")),
    attributes: parseAttributes(p.get("a")),
    gear: p.get("g") === "none" ? "none" : "best",
    target: p.get("t") || null,
    targets: intIn(p.get("n"), 1, MAX_TARGETS, DEFAULT_BUILD.targets),
    buffs: [],
    rankPower: p.get("rp") !== "0",
    belt: p.get("m") !== "free",
    fight: fightIn(p.get("f")),
  };
}

function fightIn(value: string | null): number {
  const parsed = Number(value);
  return FIGHT_LENGTHS.find((s) => s === parsed) ?? DEFAULT_BUILD.fight;
}

/** Only values that differ from the defaults go into the URL. maxLevel: the client's cap, the default level. */
export function serializeBuild(build: Build, maxLevel: number): string {
  const p = new URLSearchParams();
  if (build.classKey) p.set("c", build.classKey);
  if (build.level !== maxLevel) p.set("l", String(build.level));
  if (build.weapon !== DEFAULT_BUILD.weapon) p.set("w", String(build.weapon));
  const ranks = Object.entries(build.ranks).filter(([, rank]) => rank > 0).map(([id, rank]) => `${id}:${rank}`).join(",");
  if (ranks) p.set("r", ranks);
  if (ATTRIBUTES.some((a) => build.attributes[a.id] > 0)) p.set("a", ATTRIBUTES.map((a) => build.attributes[a.id]).join(ATTRIBUTE_SEPARATOR));
  if (build.gear !== DEFAULT_BUILD.gear) p.set("g", build.gear);
  if (build.target) p.set("t", build.target);
  if (build.targets !== DEFAULT_BUILD.targets) p.set("n", String(build.targets));
  if (!build.rankPower) p.set("rp", "0");
  if (!build.belt) p.set("m", "free");
  if (build.fight !== DEFAULT_BUILD.fight) p.set("f", String(build.fight));
  return p.toString();
}

function parseRanks(value: string | null): Record<string, number> {
  const ranks: Record<string, number> = {};
  for (const part of (value ?? "").split(",")) {
    const [id, rank] = part.split(":");
    const parsed = Number(rank);
    if (id && Number.isInteger(parsed) && parsed >= 0) ranks[id] = parsed;
  }
  return ranks;
}

/** "a=3.0.2.9": Strength, Dexterity, Intelligence and Vitality points, in ATTRIBUTES order. */
const ATTRIBUTE_SEPARATOR = ".";

function parseAttributes(value: string | null): Attributes {
  const parts = (value ?? "").split(ATTRIBUTE_SEPARATOR).map(Number);
  if (parts.length !== ATTRIBUTES.length || !parts.every((n) => Number.isInteger(n) && n >= 0)) return NO_ATTRIBUTES;
  const [str = 0, dex = 0, int = 0, vit = 0] = parts;
  return { str, dex, int, vit };
}

function intIn(value: string | null, min: number, max: number, fallback: number): number {
  const parsed = Number(value);
  return value !== null && Number.isInteger(parsed) ? Math.min(max, Math.max(min, parsed)) : fallback;
}
