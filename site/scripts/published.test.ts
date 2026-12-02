// Checks what is committed under public/snapshots, so a bad export fails CI before it deploys.
import { describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { assetIndexSchema } from "../src/lib/schemas";
import { SERVER_FIELDS } from "./publish-set";

const PUBLISHED = resolve(import.meta.dir, "../public/snapshots");
/** Lists every class's field names and types, and holds no values. */
const FIELD_NAMES_FILE = "schema.json";
const ALLOWED_FILE = /\.(json|png|tree\.txt)$/;
const versions = existsSync(PUBLISHED) ? readdirSync(PUBLISHED, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name) : [];
const json = (...path: string[]): unknown => JSON.parse(readFileSync(join(PUBLISHED, ...path), "utf-8"));

describe.each(versions)("published %s", (version) => {
  test("every indexed image exists where it points", () => {
    const missing = ["sprites", "textures"].flatMap((folder) => {
      if (!existsSync(join(PUBLISHED, version, "assets", folder, "_index.json"))) return [];
      return assetIndexSchema
        .parse(json(version, "assets", folder, "_index.json"))
        .map((entry) => entry.home ?? join(version, "assets", folder, entry.file))
        .filter((path) => !existsSync(join(PUBLISHED, path)));
    });
    expect(missing).toEqual([]);
  });

  test("ships data, images and scene trees only", () => {
    const files = readdirSync(join(PUBLISHED, version), { recursive: true, withFileTypes: true }).filter((e) => e.isFile());
    expect(files.map((e) => e.name).filter((name) => !ALLOWED_FILE.test(name))).toEqual([]);
  });

  test("carries no server address", () => {
    const hidden = Object.values(SERVER_FIELDS).flat().map((field) => `"${field}"`);
    const leaks = readdirSync(join(PUBLISHED, version), { recursive: true, withFileTypes: true })
      .filter((e) => e.isFile() && e.name.endsWith(".json") && e.name !== FIELD_NAMES_FILE)
      .map((e) => join(e.parentPath, e.name))
      .filter((path) => {
        const text = readFileSync(path, "utf-8");
        return hidden.some((field) => text.includes(field));
      });
    expect(leaks).toEqual([]);
  });
});

test.skipIf(!versions.length)("no published image is stored twice", () => {
  const byHash = new Map<string, string[]>();
  for (const e of readdirSync(PUBLISHED, { recursive: true, withFileTypes: true })) {
    if (!e.isFile() || !e.name.endsWith(".png")) continue;
    const path = join(e.parentPath, e.name);
    const hash = createHash("sha256").update(readFileSync(path)).digest("hex");
    byHash.set(hash, [...(byHash.get(hash) ?? []), path]);
  }
  expect([...byHash.values()].filter((paths) => paths.length > 1)).toEqual([]);
});
