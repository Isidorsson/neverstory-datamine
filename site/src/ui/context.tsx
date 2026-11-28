// The loaded snapshot plus navigation helpers, shared by every view.
import { createContext, useContext } from "react";
import type { Entity, Snapshot } from "../lib/model";
import type { CellContext } from "../lib/query";
import { navigate, toHash, type Route } from "../lib/router";
import type { VersionEntry } from "../lib/schemas";

export type App = {
  snapshot: Snapshot;
  versions: VersionEntry[];
  version: string;
  go: (route: Route, options?: { replace?: boolean }) => void;
  href: (route: Route) => string;
  cellContext: CellContext;
  entityRoute: (entity: Entity) => Route;
  openPalette: () => void;
};

const AppContext = createContext<App | null>(null);

export const AppProvider = AppContext.Provider;

export function useApp(): App {
  const app = useContext(AppContext);
  if (!app) throw new Error("useApp needs an AppProvider");
  return app;
}

export function makeApp(snapshot: Snapshot, versions: VersionEntry[], openPalette: () => void): App {
  const version = snapshot.version;
  const latest = versions[0]?.version ?? version;
  // Keep URLs short: the newest version is the default and is left out.
  const urlVersion = version === latest ? null : version;
  return {
    snapshot,
    versions,
    version,
    go: (route, options) => navigate(route, urlVersion, options),
    href: (route) => toHash(route, urlVersion),
    cellContext: { typeInfo: snapshot.typeInfo, labelOf: (key) => snapshot.byKey.get(key)?.label ?? null },
    entityRoute: (entity) => ({ view: "type", type: entity.type, key: entity.key }),
    openPalette,
  };
}
