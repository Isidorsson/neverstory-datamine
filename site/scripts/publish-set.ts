// What the public site ships: which images (every sprite, plus only the textures some record or scene points at),
// where each is stored, and which fields stay out.
// Mirrors the site's lookup order (src/lib/model.ts): a Sprite ref tries sprites first, a Texture2D ref textures first.

export type AssetIndexEntry = { file: string; name: string; asset?: string };
export type ImageRef = { kind: "Sprite" | "Texture2D"; name: string };

const IMAGE_REF = /"(Sprite|Texture2D):([^"]+)"/g;

export function findImageRefs(jsonText: string): ImageRef[] {
  return [...jsonText.matchAll(IMAGE_REF)].flatMap((match) => {
    const [, kind, name] = match;
    return (kind === "Sprite" || kind === "Texture2D") && name ? [{ kind, name }] : [];
  });
}

export function neededTextures(refs: ImageRef[], sprites: AssetIndexEntry[], textures: AssetIndexEntry[]): AssetIndexEntry[] {
  const spriteNames = new Set(sprites.map((entry) => entry.name));
  const textureByName = new Map<string, AssetIndexEntry>();
  for (const entry of textures) if (!textureByName.has(entry.name)) textureByName.set(entry.name, entry);
  const needed = new Map<string, AssetIndexEntry>();
  for (const ref of refs) {
    if (ref.kind === "Sprite" && spriteNames.has(ref.name)) continue;
    const texture = textureByName.get(ref.name);
    if (texture) needed.set(texture.file, texture);
  }
  return [...needed.values()].sort((a, b) => a.file.localeCompare(b.file));
}

/**
 * Gives each image one home: the first place, oldest version first, that the same bytes turn up. Every other use
 * points at it, so publishing a version never moves the images of the ones before.
 */
export class SharedImages {
  private readonly homes = new Map<string, string>();

  /** Where the image is stored. The caller copies the file only when that is the path it asked for. */
  homeOf(path: string, hash: string): string {
    const home = this.homes.get(hash) ?? path;
    this.homes.set(hash, home);
    return home;
  }
}

/** Where the game's server is and how to verify it: nothing on the site needs it, so it stays out of the public data. */
export const SERVER_FIELDS: Record<string, readonly string[]> = { OnlineCatalog: ["endpoint", "certificateSha256"] };

export function withoutServerFields(type: string, records: Record<string, unknown>[]): Record<string, unknown>[] {
  const hidden = SERVER_FIELDS[type];
  if (!hidden) return records;
  return records.map((record) => Object.fromEntries(Object.entries(record).filter(([field]) => !hidden.includes(field))));
}

/** The same fields inside a diff-from-<base>.json, whose data part is { type: { changed: { record: { field: [old, new] } } } }. */
export function diffWithoutServerFields(diff: Record<string, unknown>): Record<string, unknown> {
  if (!isRecord(diff.data)) return diff;
  const data = Object.fromEntries(
    Object.entries(diff.data).map(([type, changes]) => {
      const hidden = SERVER_FIELDS[type];
      if (!hidden || !isRecord(changes) || !isRecord(changes.changed)) return [type, changes];
      const changed = Object.entries(changes.changed).flatMap(([key, fields]) => {
        if (!isRecord(fields)) return [[key, fields] as const];
        const kept = Object.entries(fields).filter(([field]) => !hidden.includes(field));
        return kept.length ? [[key, Object.fromEntries(kept)] as const] : [];
      });
      return [type, { ...changes, changed: Object.fromEntries(changed) }];
    }),
  );
  return { ...diff, data };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
