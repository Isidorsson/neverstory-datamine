// The in-memory model of one snapshot: entities by type, a name index, backlinks and scene placements.
import { snapshotUrl } from "./paths";
import { collectRefs, parseRef } from "./refs";
import { withDistinctLabels } from "./rooms";
import type { AssetEntry, Rec, Scene, VersionEntry } from "./schemas";
import { TypeInfo } from "./typeinfo";

export type Entity = { type: string; key: string; label: string; record: Rec; icon: string | null };
export type Backlink = { from: Entity; path: string };
export type Placement = { scene: string; path: string; position: [number, number, number]; component: string; active: boolean };

export const ASSET_FOLDERS = ["textures", "sprites", "meshes", "audio", "fonts", "text"] as const;
export type AssetFolder = (typeof ASSET_FOLDERS)[number];

export type AssetCatalog = {
  sourceVersion: string | null;
  folders: Map<AssetFolder, AssetEntry[]>;
  url: (kind: string, name: string) => string | null;
  fileUrl: (folder: AssetFolder, file: string) => string;
};

export type Snapshot = {
  version: string;
  entry: VersionEntry;
  types: Map<string, Entity[]>;
  byKey: Map<string, Entity>;
  backlinks: Map<string, Backlink[]>;
  placements: Map<string, Placement[]>;
  scenes: Scene[];
  typeInfo: TypeInfo;
  assets: AssetCatalog;
};

export type SnapshotParts = {
  entry: VersionEntry;
  data: Map<string, Rec[]>;
  scenes: Scene[];
  typeInfo: TypeInfo;
  assets: AssetCatalog;
};

const ICON_FIELDS = ["icon", "hudPortrait", "portrait"] as const;
// A sprite whose texture is a single image may only exist as the texture, and vice versa.
const IMAGE_LOOKUP_ORDER: Record<string, AssetFolder[]> = {
  Sprite: ["sprites", "textures"],
  Texture2D: ["textures", "sprites"],
};

export function buildSnapshot(parts: SnapshotParts): Snapshot {
  const types = new Map<string, Entity[]>();
  const byKey = new Map<string, Entity>();
  for (const [type, records] of parts.data) {
    const entities = toEntities(type, records);
    types.set(type, entities);
    for (const entity of entities) if (!byKey.has(entity.key)) byKey.set(entity.key, entity);
  }
  return {
    version: parts.entry.version,
    entry: parts.entry,
    types,
    byKey,
    backlinks: buildBacklinks(byKey),
    placements: buildPlacements(parts.scenes, byKey),
    scenes: parts.scenes,
    typeInfo: parts.typeInfo,
    assets: parts.assets,
  };
}

/** Every entity of one type, with labels that tell apart the rooms that share a name. */
export function toEntities(type: string, records: Rec[]): Entity[] {
  const entities = records.map((record) => toEntity(type, record));
  return type === "RoomDefinition" ? withDistinctLabels(entities) : entities;
}

export function toEntity(type: string, record: Rec): Entity {
  const key = text(record.m_Name) ?? text(record.id) ?? "(unnamed)";
  const label = text(record.displayName) ?? text(record.title) ?? key;
  const iconRef = ICON_FIELDS.map((field) => parseRef(record[field])).find((ref) => ref !== null && ref !== undefined);
  return { type, key, label, record, icon: iconRef ? `${iconRef.kind}:${iconRef.name}` : null };
}

function buildBacklinks(byKey: Map<string, Entity>): Map<string, Backlink[]> {
  const backlinks = new Map<string, Backlink[]>();
  for (const entity of new Set(byKey.values())) {
    for (const { ref, path } of collectRefs(entity.record)) {
      if (ref.kind !== "MonoBehaviour" || ref.name === entity.key || !byKey.has(ref.name)) continue;
      const list = backlinks.get(ref.name) ?? [];
      list.push({ from: entity, path });
      backlinks.set(ref.name, list);
    }
  }
  return backlinks;
}

function buildPlacements(scenes: Scene[], byKey: Map<string, Entity>): Map<string, Placement[]> {
  const placements = new Map<string, Placement[]>();
  for (const scene of scenes) {
    for (const placed of scene.placed) {
      for (const [component, data] of Object.entries(placed.components)) {
        for (const { ref } of collectRefs(data)) {
          if (ref.kind !== "MonoBehaviour" || !byKey.has(ref.name)) continue;
          const list = placements.get(ref.name) ?? [];
          list.push({ scene: scene.scene, path: placed.path, position: placed.position, component, active: placed.active });
          placements.set(ref.name, list);
        }
      }
    }
  }
  return placements;
}

export function makeAssetCatalog(sourceVersion: string | null, folders: Map<AssetFolder, AssetEntry[]>): AssetCatalog {
  const byName = new Map<string, Map<string, string>>();
  const homes = new Map<string, string>();
  for (const [folder, entries] of folders) {
    for (const entry of entries) if (entry.home) homes.set(`${folder}/${entry.file}`, entry.home);
    const names = new Map<string, string>();
    for (const entry of entries) if (!names.has(entry.name)) names.set(entry.name, entry.file);
    byName.set(folder, names);
  }
  const fileUrl = (folder: AssetFolder, file: string) =>
    snapshotUrl((homes.get(`${folder}/${file}`) ?? `${sourceVersion}/assets/${folder}/${file}`).split("/").map(encodeURIComponent).join("/"));
  const url = (kind: string, name: string) => {
    if (!sourceVersion) return null;
    for (const folder of IMAGE_LOOKUP_ORDER[kind] ?? []) {
      const file = byName.get(folder)?.get(name);
      if (file) return fileUrl(folder, file);
    }
    return null;
  };
  return { sourceVersion, folders, url, fileUrl };
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() !== "" ? value : null;
}
