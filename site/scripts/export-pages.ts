// Copies the public part of ../snapshots into public/snapshots, which Vite ships as-is in the build.
// Public: data, schema, scenes, manifests, diffs, all sprites, and only the textures the data points at.
// Left out: decompiled code, meshes, fonts, text assets, unreferenced textures and the server's address.
// Identical images are stored once: the other _index.json entries name the file that has the bytes as their home.
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { listVersions } from "../snapshots-plugin";
import { compareVersions } from "../src/lib/versions";
import {
  diffWithoutServerFields,
  findImageRefs,
  neededTextures,
  SharedImages,
  withoutServerFields,
  type AssetIndexEntry,
  type ImageRef,
} from "./publish-set";

const SOURCE = resolve(import.meta.dir, "../../snapshots");
const OUT = resolve(import.meta.dir, "../public/snapshots");
const TOP_LEVEL_FILES = /^(manifest\.json|schema\.json)$/;
const DIFF_FILES = /^diff-.*\.json$/;

function main(): void {
  if (!existsSync(SOURCE)) throw new Error(`No snapshots at ${SOURCE}; run mine.ps1 first`);
  rmSync(OUT, { recursive: true, force: true });
  const versions = readdirSync(SOURCE, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort(compareVersions);
  const refs = versions.flatMap((version) => collectRefs(join(SOURCE, version)));
  const images = new SharedImages();
  for (const version of versions) exportVersion(version, refs, images);
  writeFileSync(join(OUT, "index.json"), JSON.stringify(listVersions(OUT)));
  console.log(`Exported ${versions.length} versions to ${OUT}`);
}

function exportVersion(version: string, refs: ImageRef[], images: SharedImages): void {
  const from = join(SOURCE, version);
  const to = join(OUT, version);
  mkdirSync(to, { recursive: true });
  for (const file of readdirSync(from)) {
    if (TOP_LEVEL_FILES.test(file)) cpSync(join(from, file), join(to, file));
    if (DIFF_FILES.test(file)) exportDiff(join(from, file), join(to, file));
  }
  if (existsSync(join(from, "data"))) exportData(join(from, "data"), join(to, "data"));
  if (existsSync(join(from, "scenes"))) cpSync(join(from, "scenes"), join(to, "scenes"), { recursive: true });
  const sprites = readIndex(join(from, "assets", "sprites"));
  const textures = readIndex(join(from, "assets", "textures"));
  if (sprites.length) copyAssets(version, "sprites", sprites, images);
  if (textures.length) copyAssets(version, "textures", neededTextures(refs, sprites, textures), images);
}

function exportDiff(from: string, to: string): void {
  const diff = readJson<Record<string, unknown>>(from);
  const kept = diffWithoutServerFields(diff);
  if (Bun.deepEquals(kept, diff)) cpSync(from, to);
  else writeJson(to, kept);
}

function exportData(from: string, to: string): void {
  mkdirSync(to, { recursive: true });
  for (const file of readdirSync(from)) {
    const records = readJson<Record<string, unknown>[]>(join(from, file));
    const kept = withoutServerFields(file.replace(/\.json$/, ""), records);
    if (kept === records) cpSync(join(from, file), join(to, file));
    else writeJson(join(to, file), kept);
  }
}

function copyAssets(version: string, folder: string, entries: AssetIndexEntry[], images: SharedImages): void {
  const from = join(SOURCE, version, "assets", folder);
  const to = join(OUT, version, "assets", folder);
  mkdirSync(to, { recursive: true });
  const index = entries.map((entry) => {
    const path = join(from, entry.file);
    const own = `${version}/assets/${folder}/${entry.file}`;
    const home = images.homeOf(own, createHash("sha256").update(readFileSync(path)).digest("hex"));
    if (home !== own) return { ...entry, home };
    cpSync(path, join(to, entry.file));
    return entry;
  });
  writeFileSync(join(to, "_index.json"), JSON.stringify(index));
}

function readIndex(dir: string): AssetIndexEntry[] {
  const path = join(dir, "_index.json");
  return existsSync(path) ? readJson(path) : [];
}

/** Pipeline output, written by this repo, so its shape is trusted here. */
function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, "utf-8")) as T;
}

function writeJson(path: string, value: unknown): void {
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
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
