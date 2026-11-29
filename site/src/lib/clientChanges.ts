// What a version changed outside the data records: settings on scene objects, and which code files were touched.
import type { FieldChange } from "./diff";
import type { CodeFileChange, VersionDiff } from "./schemas";

export type SettingChange = { scene: string; object: string; fields: FieldChange[] };
export type CodeFile = CodeFileChange & { name: string };
export type CodeArea = { area: string; added: number; removed: number; files: CodeFile[] };
export type ClientChanges = { settings: SettingChange[]; code: CodeArea[] };

/** Files directly in the assembly folder rather than in a namespace folder. */
const ROOT_AREA = "General";

export function clientChanges(diff: VersionDiff): ClientChanges {
  const settings = diff.settings.map((s) => ({
    scene: s.scene,
    object: s.object,
    fields: Object.entries(s.fields).map(([path, [before, after]]) => ({ path, before, after })),
  }));
  return { settings, code: groupByArea(diff.code.map((f) => ({ ...f, name: fileName(f.path) }))) };
}

export function hasClientChanges(changes: ClientChanges): boolean {
  return changes.settings.length > 0 || changes.code.length > 0;
}

/** "DesertRPG.Runtime/DesertRPG.Online/SnapshotBuffer.cs" is in Online. */
export function codeArea(path: string): string {
  const parts = path.split("/");
  const folder = parts.length > 2 ? parts[parts.length - 2] : undefined;
  return folder?.split(".").at(-1) ?? ROOT_AREA;
}

/** Keeps the settings and files whose scene, object, field, area or path matches the search. */
export function filterClientChanges(changes: ClientChanges, needle: string): ClientChanges {
  const q = needle.trim().toLowerCase();
  if (!q) return changes;
  const hit = (text: string) => text.toLowerCase().includes(q);
  const settings = changes.settings
    .map((s) => (hit(s.scene) || hit(s.object) ? s : { ...s, fields: s.fields.filter((f) => hit(f.path)) }))
    .filter((s) => s.fields.length > 0);
  const code = groupByArea(changes.code.flatMap((a) => (hit(a.area) ? a.files : a.files.filter((f) => hit(f.path)))));
  return { settings, code };
}

function groupByArea(files: CodeFile[]): CodeArea[] {
  const areas = new Map<string, CodeFile[]>();
  for (const f of files) areas.set(codeArea(f.path), [...(areas.get(codeArea(f.path)) ?? []), f]);
  return [...areas.entries()]
    .map(([area, list]) => ({ area, added: sum(list, "added"), removed: sum(list, "removed"), files: list.sort(byLinesChanged) }))
    .sort(byLinesChanged);
}

function byLinesChanged(a: { added: number; removed: number }, b: { added: number; removed: number }): number {
  return b.added + b.removed - (a.added + a.removed);
}

function sum(files: CodeFile[], key: "added" | "removed"): number {
  return files.reduce((total, f) => total + f[key], 0);
}

function fileName(path: string): string {
  return (path.split("/").at(-1) ?? path).replace(/\.cs$/, "");
}
