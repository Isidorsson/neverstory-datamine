// Which image files the public site needs: every sprite, plus only the textures some record or scene points at.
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
