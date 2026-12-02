// Hash routing: every view and selection is a shareable link, and back/forward work.
import { useSyncExternalStore } from "react";

export type Route =
  | { view: "overview" }
  | { view: "type"; type: string; key?: string }
  | { view: "scenes"; scene?: string }
  | { view: "worldmap" }
  | { view: "gallery"; folder: string; file?: string }
  | { view: "changelog"; from?: string; to?: string }
  /** build: the planner's own query string (see lib/skills/build.ts). */
  | { view: "skills"; build: string }
  | { view: "damage" }
  | { view: "leveling" }
  | { view: "enchanting" }
  | { view: "quests" };

export type AppLocation = { route: Route; version: string | null };

export function parseHash(hash: string): AppLocation {
  const [pathPart = "", queryPart = ""] = hash.replace(/^#/, "").split("?");
  const params = new URLSearchParams(queryPart);
  const [head, ...rest] = pathPart.split("/").filter(Boolean).map(decodeURIComponent);
  const version = params.get("v");
  const at = (route: Route): AppLocation => ({ route, version });
  switch (head) {
    case "t":
      return rest[0] ? at(withOptional({ view: "type", type: rest[0] }, "key", rest[1])) : at({ view: "overview" });
    case "scenes":
      return at(withOptional({ view: "scenes" }, "scene", rest[0]));
    case "map":
      return at({ view: "worldmap" });
    case "gallery":
      return at(withOptional({ view: "gallery", folder: rest[0] ?? "sprites" }, "file", rest[1]));
    case "changelog":
      return at({ view: "changelog", ...optional("from", params.get("from")), ...optional("to", params.get("to")) });
    case "skills": {
      params.delete("v");
      return at({ view: "skills", build: params.toString() });
    }
    case "damage":
    case "leveling":
    case "enchanting":
    case "quests":
      return at({ view: head });
    default:
      return at({ view: "overview" });
  }
}

export function toHash(route: Route, version: string | null): string {
  const params = new URLSearchParams();
  if (version) params.set("v", version);
  const path = routePath(route, params);
  const query = params.toString();
  return `#/${path}${query ? `?${query}` : ""}`;
}

function routePath(route: Route, params: URLSearchParams): string {
  const enc = encodeURIComponent;
  switch (route.view) {
    case "overview":
      return "";
    case "type":
      return route.key ? `t/${enc(route.type)}/${enc(route.key)}` : `t/${enc(route.type)}`;
    case "scenes":
      return route.scene ? `scenes/${enc(route.scene)}` : "scenes";
    case "worldmap":
      return "map";
    case "gallery":
      return route.file ? `gallery/${enc(route.folder)}/${enc(route.file)}` : `gallery/${enc(route.folder)}`;
    case "changelog":
      if (route.from) params.set("from", route.from);
      if (route.to) params.set("to", route.to);
      return "changelog";
    case "skills":
      for (const [key, value] of new URLSearchParams(route.build)) params.set(key, value);
      return "skills";
    case "damage":
    case "leveling":
    case "enchanting":
    case "quests":
      return route.view;
  }
}

function optional<K extends string>(key: K, value: string | null | undefined): Partial<Record<K, string>> {
  return value ? ({ [key]: value } as Record<K, string>) : {};
}

function withOptional<R extends Route, K extends string>(route: R, key: K, value: string | undefined): R {
  return { ...route, ...optional(key, value) };
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

let lastHash = "";
let lastLocation: AppLocation = parseHash("");

export function useAppLocation(): AppLocation {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash);
  if (hash !== lastHash) {
    lastHash = hash;
    lastLocation = parseHash(hash);
  }
  return lastLocation;
}

export function navigate(route: Route, version: string | null, options: { replace?: boolean } = {}): void {
  const hash = toHash(route, version);
  if (options.replace) window.history.replaceState(null, "", hash);
  else window.location.hash = hash;
  if (options.replace) window.dispatchEvent(new HashChangeEvent("hashchange"));
}
