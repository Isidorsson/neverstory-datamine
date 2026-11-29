// Fetching snapshot files. Each loader is cached so React's use() gets a stable promise.
import type { z } from "zod";
import { ASSET_FOLDERS, buildSnapshot, makeAssetCatalog, type AssetFolder, type Snapshot } from "./model";
import {
  assetIndexSchema,
  recordSchema,
  sceneIndexSchema,
  sceneSchema,
  typeSchemaSchema,
  versionDiffSchema,
  versionEntrySchema,
  type AssetEntry,
  type Rec,
  type VersionDiff,
  type VersionEntry,
} from "./schemas";
import { snapshotUrl } from "./paths";
import { TypeInfo } from "./typeinfo";
import { compareVersions } from "./versions";

const cache = new Map<string, Promise<unknown>>();

function cached<T>(key: string, load: () => Promise<T>): Promise<T> {
  let promise = cache.get(key) as Promise<T> | undefined;
  if (!promise) {
    promise = load();
    cache.set(key, promise);
  }
  return promise;
}

async function fetchJson<S extends z.ZodType>(url: string, schema: S): Promise<z.infer<S>> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  const parsed = schema.safeParse(await response.json());
  if (!parsed.success) throw new Error(`${url}: unexpected shape: ${parsed.error.message}`);
  return parsed.data;
}

export function getVersions(): Promise<VersionEntry[]> {
  return cached("versions", async () => {
    const entries = await fetchJson(snapshotUrl("index.json"), versionEntrySchema.array());
    return entries.sort((a, b) => compareVersions(b.version, a.version));
  });
}

export function getSnapshot(version: string): Promise<Snapshot> {
  return cached(`snapshot:${version}`, async () => {
    const versions = await getVersions();
    const entry = versions.find((v) => v.version === version);
    if (!entry) throw new Error(`No snapshot ${version}`);
    const base = snapshotUrl(version);
    const [data, scenes, schema, assets] = await Promise.all([
      loadData(base, entry),
      entry.hasScenes ? loadScenes(base) : [],
      entry.hasSchema ? fetchJson(`${base}/schema.json`, typeSchemaSchema) : null,
      loadAssets(versions, entry),
    ]);
    return buildSnapshot({ entry, data, scenes, typeInfo: new TypeInfo(schema), assets });
  });
}

/** Just the records, for comparing two versions without building the full model. */
export function getData(version: string): Promise<Map<string, Rec[]>> {
  return cached(`data:${version}`, async () => {
    const entry = (await getVersions()).find((v) => v.version === version);
    if (!entry) throw new Error(`No snapshot ${version}`);
    return loadData(snapshotUrl(version), entry);
  });
}

/** The pipeline's settings and code changes for a version against a base, or null when none were recorded. */
export function getVersionDiff(version: string, base: string): Promise<VersionDiff | null> {
  return cached(`diff:${version}:${base}`, async () => {
    const entry = (await getVersions()).find((v) => v.version === version);
    if (!entry?.manifest.steps?.[`diff-from-${base}`]) return null;
    return fetchJson(snapshotUrl(`${version}/diff-from-${base}.json`), versionDiffSchema);
  });
}

async function loadData(base: string, entry: VersionEntry): Promise<Map<string, Rec[]>> {
  const loaded = await Promise.all(
    entry.dataTypes.map(async (type) => [type, await fetchJson(`${base}/data/${type}.json`, recordSchema.array())] as const),
  );
  return new Map(loaded);
}

async function loadScenes(base: string) {
  const index = await fetchJson(`${base}/scenes/index.json`, sceneIndexSchema);
  return Promise.all(Object.keys(index).map((name) => fetchJson(`${base}/scenes/${encodeURIComponent(name)}.json`, sceneSchema)));
}

const isAssetFolder = (folder: string): folder is AssetFolder => (ASSET_FOLDERS as readonly string[]).includes(folder);

/** Assets come from this version, or the newest snapshot that has them (older snapshots may lack media). */
async function loadAssets(versions: VersionEntry[], entry: VersionEntry) {
  const source = entry.assetFolders.length ? entry : versions.find((v) => v.assetFolders.length);
  const folders = new Map<AssetFolder, AssetEntry[]>();
  if (!source) return makeAssetCatalog(null, folders);
  await Promise.all(
    source.assetFolders.filter(isAssetFolder).map(async (folder) => {
      folders.set(folder, await fetchJson(snapshotUrl(`${source.version}/assets/${folder}/_index.json`), assetIndexSchema));
    }),
  );
  return makeAssetCatalog(source.version, folders);
}

export function sceneTreeUrl(version: string, scene: string): string {
  return snapshotUrl(`${version}/scenes/${encodeURIComponent(scene)}.tree.txt`);
}
