// Left navigation: grouped pages with counts, plus every other data type under "Other data".
import { LISTED_TYPES, NAV_GROUPS, typeTitle, type NavItem } from "../lib/catalog";
import type { Route } from "../lib/router";
import { useApp } from "../ui/context";
import { cx } from "../ui/primitives";

export function Sidebar({ route }: { route: Route }) {
  const { snapshot, href } = useApp();
  const others = [...snapshot.types.keys()].filter((t) => !LISTED_TYPES.has(t)).sort();
  return (
    <nav className="flex w-52 shrink-0 flex-col overflow-y-auto border-r border-line bg-panel/30 py-3">
      {NAV_GROUPS.map((group) => (
        <div key={group.title} className="mb-3">
          <div className="px-4 pb-1 text-[10px] font-semibold tracking-widest text-muted/70 uppercase">{group.title}</div>
          {group.items.filter((item) => isAvailable(item, snapshot)).map((item) => (
            <NavLink key={item.title} href={href(itemRoute(item))} active={isActive(item, route)} count={count(item, snapshot)}>
              {item.title}
            </NavLink>
          ))}
        </div>
      ))}
      {others.length > 0 && (
        <details className="mb-3">
          <summary className="cursor-pointer px-4 pb-1 text-[10px] font-semibold tracking-widest text-muted/70 uppercase hover:text-muted">Other data</summary>
          {others.map((type) => (
            <NavLink key={type} href={href({ view: "type", type })} active={route.view === "type" && route.type === type} count={snapshot.types.get(type)?.length}>
              {typeTitle(type)}
            </NavLink>
          ))}
        </details>
      )}
    </nav>
  );
}

function NavLink({ href, active, count, children }: { href: string; active: boolean; count: number | undefined; children: React.ReactNode }) {
  return (
    <a href={href} className={cx("mx-2 flex items-center rounded-md px-2.5 py-1 text-sm", active ? "bg-accent/15 font-medium text-accent" : "text-zinc-300 hover:bg-raised hover:text-white")}>
      <span className="flex-1 truncate">{children}</span>
      {count !== undefined && <span className={cx("text-[11px] tabular-nums", active ? "text-accent/80" : "text-muted/70")}>{count}</span>}
    </a>
  );
}

function itemRoute(item: NavItem): Route {
  if (item.kind === "type") return { view: "type", type: item.type };
  if (item.view === "gallery") return { view: "gallery", folder: item.folder ?? "sprites" };
  if (item.view === "patchnotes") return { view: "patchnotes" };
  return { view: item.view };
}

function isActive(item: NavItem, route: Route): boolean {
  if (item.kind === "type") return route.view === "type" && route.type === item.type;
  if (item.view === "gallery") return route.view === "gallery" && route.folder === item.folder;
  return route.view === item.view;
}

/** Gallery folders that were not published (the public build ships sprites and some textures only). */
function isAvailable(item: NavItem, snapshot: ReturnType<typeof useApp>["snapshot"]): boolean {
  return !(item.kind === "view" && item.view === "gallery" && item.folder && !snapshot.assets.folders.has(item.folder));
}

function count(item: NavItem, snapshot: ReturnType<typeof useApp>["snapshot"]): number | undefined {
  if (item.kind === "type") return snapshot.types.get(item.type)?.length;
  if (item.view === "scenes") return snapshot.scenes.length;
  if (item.view === "gallery" && item.folder) return snapshot.assets.folders.get(item.folder)?.length;
  return undefined;
}
