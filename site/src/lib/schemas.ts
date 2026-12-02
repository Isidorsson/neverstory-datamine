// Shapes of the files the pipeline writes. Parsed once at the fetch boundary.
import { z } from "zod";

export const recordSchema = z.record(z.string(), z.unknown());
export type Rec = z.infer<typeof recordSchema>;

export const versionEntrySchema = z.object({
  version: z.string(),
  hasSchema: z.boolean(),
  hasScenes: z.boolean(),
  dataTypes: z.array(z.string()),
  assetFolders: z.array(z.string()),
  manifest: z.object({
    game: z.object({ client_version: z.string(), unity_version: z.string(), build_guid: z.string() }).partial().optional(),
    note: z.string().optional(),
    steps: z.record(z.string(), recordSchema).optional(),
  }),
});
export type VersionEntry = z.infer<typeof versionEntrySchema>;

const literalSchema = z.union([z.number(), z.boolean()]);

export const fieldSpecSchema = z.object({
  type: z.string(),
  tooltip: z.string().optional(),
  header: z.string().optional(),
  /** The field's literal initializer in the client code, when it has one. */
  default: literalSchema.optional(),
});
export type FieldSpec = z.infer<typeof fieldSpecSchema>;

export const typeSchemaSchema = z.object({
  enums: z.record(z.string(), z.object({ flags: z.boolean(), values: z.record(z.string(), z.string()) })),
  classes: z.record(
    z.string(),
    z.object({
      base: z.string().nullable(),
      fields: z.record(z.string(), fieldSpecSchema),
      /** Numeric and bool `const` members: values the client never serializes, so no scene carries them. */
      constants: z.record(z.string(), z.object({ type: z.string(), value: literalSchema })).optional(),
    }),
  ),
});
export type TypeSchema = z.infer<typeof typeSchemaSchema>;

const vec3 = z.tuple([z.number(), z.number(), z.number()]);

export const placedSchema = z.object({
  path: z.string(),
  active: z.boolean(),
  position: vec3,
  rotation: z.array(z.number()),
  components: z.record(z.string(), recordSchema),
});
export type Placed = z.infer<typeof placedSchema>;

export const sceneSchema = z.object({
  scene: z.string(),
  file: z.string(),
  unity_path: z.string(),
  object_count: z.number(),
  placed: z.array(placedSchema),
  props: z.record(z.string(), z.number()),
});
export type Scene = z.infer<typeof sceneSchema>;

export const sceneIndexSchema = z.record(z.string(), z.object({ objects: z.number() }).passthrough());

/** The pipeline's diff-from-<base>.json. Its data part is left out: the site diffs the records itself. */
export const versionDiffSchema = z.object({
  settings: z.array(z.object({ scene: z.string(), object: z.string(), fields: z.record(z.string(), z.tuple([z.unknown(), z.unknown()])) })),
  code: z.array(z.object({ path: z.string(), status: z.enum(["added", "removed", "changed"]), added: z.number(), removed: z.number() })),
});
export type VersionDiff = z.infer<typeof versionDiffSchema>;
export type CodeFileChange = VersionDiff["code"][number];

export const assetIndexSchema = z.array(
  z.object({
    file: z.string(),
    name: z.string(),
    asset: z.string(),
    /** Where under snapshots/ the file is, when not in its own folder (the public export stores identical images once). */
    home: z.string().optional(),
  }),
);
export type AssetEntry = z.infer<typeof assetIndexSchema>[number];
