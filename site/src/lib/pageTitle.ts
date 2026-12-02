// The browser tab's title: what the page shows, then the site.
import { NAV_GROUPS, typeTitle } from "./catalog";
import type { Snapshot } from "./model";
import type { Route } from "./router";

export const SITE_TITLE = "Neverstory Wiki (Unofficial)";

export function pageTitle(route: Route, snapshot: Pick<Snapshot, "types">): string {
  const page = pageName(route, snapshot);
  return page ? `${page} · ${SITE_TITLE}` : SITE_TITLE;
}

function pageName(route: Route, snapshot: Pick<Snapshot, "types">): string | null {
  switch (route.view) {
    case "overview":
      return null;
    case "type":
      return snapshot.types.get(route.type)?.find((e) => e.key === route.key)?.label ?? typeTitle(route.type);
    case "scenes":
      return route.scene?.replace(/_/g, " ") ?? viewTitle(route.view);
    case "gallery":
      return route.file ?? viewTitle(route.view, route.folder);
    default:
      return viewTitle(route.view);
  }
}

function viewTitle(view: string, folder?: string): string | null {
  const items = NAV_GROUPS.flatMap((group) => group.items);
  return items.find((item) => item.kind === "view" && item.view === view && (folder === undefined || item.folder === folder))?.title ?? null;
}
