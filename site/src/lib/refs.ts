// References in the dump read "UnityType:AssetName", e.g. "MonoBehaviour:EN_goblin" or "Sprite:ICO_x".

const UNITY_TYPES = new Set([
  "MonoBehaviour", "Sprite", "Texture2D", "GameObject", "Material", "Mesh", "AnimationClip", "Transform",
  "RectTransform", "TextAsset", "AudioClip", "Font", "Shader", "Cubemap", "AnimatorController", "Avatar",
]);

export type Ref = { kind: string; name: string };

export function parseRef(value: unknown): Ref | null {
  if (typeof value !== "string") return null;
  const colon = value.indexOf(":");
  if (colon <= 0) return null;
  const kind = value.slice(0, colon);
  const name = value.slice(colon + 1);
  return UNITY_TYPES.has(kind) && name.length > 0 ? { kind, name } : null;
}

export type FoundRef = { ref: Ref; path: string };

/** Every reference inside a value, with the dotted path where it was found. */
export function collectRefs(value: unknown, path = ""): FoundRef[] {
  const ref = parseRef(value);
  if (ref) return [{ ref, path }];
  if (Array.isArray(value)) return value.flatMap((item, i) => collectRefs(item, `${path}[${i}]`));
  if (value !== null && typeof value === "object") {
    return Object.entries(value).flatMap(([key, item]) => collectRefs(item, path ? `${path}.${key}` : key));
  }
  return [];
}
