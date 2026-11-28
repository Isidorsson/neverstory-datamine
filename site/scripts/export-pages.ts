// Copies the public part of ../snapshots into public/snapshots, which Vite ships as-is in the build.
// Public: data, schema, scenes, manifests, diffs, all sprites, and only the textures the data points at.
// Left out: decompiled code, meshes, fonts, text assets and unreferenced textures.
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { listVersions } from "../snapshots-plugin";
import { findImageRefs, neededTextures, type AssetIndexEntry, type ImageRef } from "./publish-set";

const SOURCE = resolve(import.meta.dir, "../../snapshots");
const OUT = resolve(import.meta.dir, "../public/snapshots");
const TOP_LEVEL_FILES = /^(manifest\.json|schema\.json|diff-.*\.json)$/;

function main(): void {
  if (!existsSync(SOURCE)) throw new Error(`No snapshots at ${SOURCE}; run mine.ps1 first`);
  rmSync(OUT, { recursive: true, force: true });
  const versions = readdirSync(SOURCE, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);
  const refs = versions.flatMap((version) => collectRefs(join(SOURCE, version)));
  for (const version of versions) exportVersion(version, refs);
  writeFileSync(join(OUT, "index.json"), JSON.stringify(listVersions(OUT)));
  console.log(`Exported ${versions.length} versions to ${OUT}`);
}

function exportVersion(version: string, refs: ImageRef[]): void {
  const from = join(SOURCE, version);
  const to = join(OUT, version);
  mkdirSync(to, { recursive: true });
  for (const file of readdirSync(from)) if (TOP_LEVEL_FILES.test(file)) cpSync(join(from, file), join(to, file));
  for (const dir of ["data", "scenes"]) if (existsSync(join(from, dir))) cpSync(join(from, dir), join(to, dir), { recursive: true });
  const sprites = readIndex(join(from, "assets", "sprites"));
  const textures = readIndex(join(from, "assets", "textures"));
  if (sprites.length) copyAssets(version, "sprites", sprites);
  if (textures.length) copyAssets(version, "textures", neededTextures(refs, sprites, textures));
}

function copyAssets(version: string, folder: string, entries: AssetIndexEntry[]): void {
  const from = join(SOURCE, version, "assets", folder);
  const to = join(OUT, version, "assets", folder);
  mkdirSync(to, { recursive: true });
  for (const entry of entries) cpSync(join(from, entry.file), join(to, entry.file));
  writeFileSync(join(to, "_index.json"), JSON.stringify(entries));
}

function readIndex(dir: string): AssetIndexEntry[] {
  const path = join(dir, "_index.json");
  return existsSync(path) ? (JSON.parse(readFileSync(path, "utf-8")) as AssetIndexEntry[]) : [];
}

function collectRefs(versionDir: string): ImageRef[] {
  return ["data", "scenes"].flatMap((dir) => {
    const path = join(versionDir, dir);
    if (!existsSync(path)) return [];
    return readdirSync(path)
      .filter((file) => file.endsWith(".json"))
      .flatMap((file) => findImageRefs(readFileSync(join(path, file), "utf-8")));
  });
}

main();
