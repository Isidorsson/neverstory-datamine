// Global search for the command palette: entities, scenes, media and pages, ranked by match quality.
import { NAV_GROUPS, typeTitle } from "./catalog";
import type { Snapshot } from "./model";
import type { Route } from "./router";

export type PaletteResult = { id: string; title: string; subtitle: string; route: Route; icon: string | null; score: number };

const LIMIT = 60;

export function score(text: string, query: string): number {
  const haystack = text.toLowerCase();
  if (!query || !haystack) return 0;
  if (haystack === query) return 100;
  if (haystack.startsWith(query)) return 80;
  if (haystack.split(/[\s_\-:/]+/).some((word) => word.startsWith(query))) return 60;
  return haystack.includes(query) ? 40 : 0;
}

export function searchEverything(snapshot: Snapshot, rawQuery: string): PaletteResult[] {
  const query = rawQuery.trim().toLowerCase();
  if (!query) return pages().slice(0, LIMIT);
  const results: PaletteResult[] = [];
  for (const page of pages()) {
    const s = score(page.title, query);
    if (s) results.push({ ...page, score: s + 5 });
  }
  for (const [type, entities] of snapshot.types) {
    for (const entity of entities) {
      const s = Math.max(score(entity.label, query), score(entity.key, query) - 20, score(String(entity.record.id ?? ""), query) - 20);
      if (s > 0) {
        results.push({ id: `${type}:${entity.key}`, title: entity.label, subtitle: typeTitle(type), route: { view: "type", type, key: entity.key }, icon: entity.icon, score: s });
      }
    }
  }
  for (const scene of snapshot.scenes) {
    const s = score(scene.scene.replace(/_/g, " "), query);
    if (s) results.push({ id: `scene:${scene.scene}`, title: scene.scene.replace(/_/g, " "), subtitle: "Scene", route: { view: "scenes", scene: scene.scene }, icon: null, score: s - 5 });
  }
  for (const [folder, entries] of snapshot.assets.folders) {
    for (const entry of entries) {
      const s = score(entry.name, query);
      if (s >= 60) results.push({ id: `asset:${folder}:${entry.file}`, title: entry.name, subtitle: `Media · ${folder}`, route: { view: "gallery", folder, file: entry.file }, icon: null, score: s - 30 });
    }
  }
  return results.sort((a, b) => b.score - a.score || a.title.localeCompare(b.title)).slice(0, LIMIT);
}

function pages(): PaletteResult[] {
  return NAV_GROUPS.flatMap((group) =>
    group.items.map((item): PaletteResult => {
      const route: Route =
        item.kind === "type"
          ? { view: "type", type: item.type }
          : item.view === "gallery"
            ? { view: "gallery", folder: item.folder ?? "sprites" }
            : item.view === "patchnotes"
              ? { view: "patchnotes" }
              : { view: item.view };
      return { id: `page:${item.title}`, title: item.title, subtitle: `Go to · ${group.title}`, route, icon: null, score: 0 };
    }),
  );
}
