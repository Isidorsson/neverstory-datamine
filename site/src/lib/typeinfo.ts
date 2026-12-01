// Declared C# types from schema.json: turns enum numbers into names and finds field tooltips.
import type { FieldSpec, TypeSchema } from "./schemas";

export type FieldKind = "enum" | "flags" | "bool" | "number" | "string" | "ref" | "other";

export type FieldInfo = { spec: FieldSpec | null; kind: FieldKind; enumType?: string; elementType: string | null };

const NUMBER_TYPES = new Set(["int", "float", "double", "long", "short", "byte", "uint", "ulong", "ushort", "sbyte"]);
const UNITY_REF_TYPES = new Set(["Sprite", "Texture2D", "GameObject", "Material", "Mesh", "AudioClip", "TextAsset", "Font"]);

type ClassInfo = TypeSchema["classes"][string];

export class TypeInfo {
  private readonly classes = new Map<string, ClassInfo>();
  private readonly describeCache = new Map<string, FieldInfo>();

  constructor(private readonly schema: TypeSchema | null) {
    for (const [name, info] of Object.entries(schema?.classes ?? {})) {
      this.classes.set(name, info);
      const short = name.split(".").at(-1) ?? name;
      if (!this.classes.has(short)) this.classes.set(short, info);
    }
  }

  get available(): boolean {
    return this.schema !== null;
  }

  /** A field on a class, following base classes. */
  field(className: string, fieldName: string): FieldSpec | null {
    let current: string | null = className;
    for (let guard = 0; current && guard < 10; guard++) {
      const info: ClassInfo | undefined = this.classes.get(current);
      const spec = info?.fields[fieldName];
      if (spec) return spec;
      current = info?.base ?? null;
    }
    return null;
  }

  /** The literal default the client code gives a field, following base classes. */
  fieldDefault(className: string, fieldName: string): number | boolean | undefined {
    return this.field(className, fieldName)?.default;
  }

  /** A `const` member's value on a class, following base classes. */
  constant(className: string, name: string): number | boolean | undefined {
    let current: string | null = className;
    for (let guard = 0; current && guard < 10; guard++) {
      const info: ClassInfo | undefined = this.classes.get(current);
      const found = info?.constants?.[name];
      if (found) return found.value;
      current = info?.base ?? null;
    }
    return undefined;
  }

  /** Field info for a dotted path like "objectives.kind" or "stats.critChance" (array indexes ignored). */
  describe(className: string, path: string): FieldInfo {
    const normalized = path.replace(/\[\d+\]/g, "");
    const key = `${className}|${normalized}`;
    const cached = this.describeCache.get(key);
    if (cached) return cached;
    let owner: string | null = className;
    let spec: FieldSpec | null = null;
    for (const segment of normalized.split(".").filter(Boolean)) {
      spec = owner ? this.field(owner, segment) : null;
      owner = spec ? this.elementType(spec.type) : null;
    }
    const info = this.classify(spec);
    this.describeCache.set(key, info);
    return info;
  }

  enumLabel(enumType: string, value: number): string {
    const info = this.schema?.enums[enumType];
    if (!info) return String(value);
    const exact = info.values[String(value)];
    if (exact !== undefined) return exact;
    if (!info.flags) return String(value);
    const names = Object.entries(info.values)
      .filter(([bit]) => Number(bit) !== 0 && (value & Number(bit)) === Number(bit))
      .map(([, name]) => name);
    return names.length ? names.join(" | ") : String(value);
  }

  enumValues(enumType: string): [number, string][] {
    const info = this.schema?.enums[enumType];
    return info ? Object.entries(info.values).map(([v, name]) => [Number(v), name]) : [];
  }

  private classify(spec: FieldSpec | null): FieldInfo {
    if (!spec) return { spec: null, kind: "other", elementType: null };
    const element = this.elementType(spec.type);
    const enumInfo = this.schema?.enums[element];
    if (enumInfo) return { spec, kind: enumInfo.flags ? "flags" : "enum", enumType: element, elementType: element };
    if (element === "bool") return { spec, kind: "bool", elementType: element };
    if (NUMBER_TYPES.has(element)) return { spec, kind: "number", elementType: element };
    if (element === "string") return { spec, kind: "string", elementType: element };
    if (UNITY_REF_TYPES.has(element) || this.isScriptableObject(element)) return { spec, kind: "ref", elementType: element };
    return { spec, kind: "other", elementType: element };
  }

  private elementType(type: string): string {
    return type.replace(/\[\]$/, "");
  }

  private isScriptableObject(name: string): boolean {
    let current: string | null = name;
    for (let guard = 0; current && guard < 10; guard++) {
      if (current === "ScriptableObject") return true;
      current = this.classes.get(current)?.base ?? null;
    }
    return false;
  }
}
