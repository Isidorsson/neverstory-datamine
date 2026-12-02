// Left navigation: grouped pages with counts, plus every other data type under "More".
import { LISTED_TYPES, NAV_GROUPS, navRoute, typeTitle, type NavItem } from "../lib/catalog";
import type { Route } from "../lib/router";
import { useApp } from "../ui/context";
import { cx } from "../ui/primitives";

const NAV = "flex-col overflow-y-auto py-3";

/** Always there on wide screens; narrow ones have the MenuDrawer instead. */
export function Sidebar({ route }: { route: Route }) {
  return (
    <nav className={cx(NAV, "hidden w-52 shrink-0 border-r border-line bg-panel/30 lg:flex")}>
      <NavList route={route} />
    </nav>
  );
}

/** The same navigation as a modal drawer, closed by a pick, a tap outside, its button or Esc. */
export function MenuDrawer({ route, onClose }: { route: Route; onClose: () => void }) {
  return (
    <dialog
      ref={(el) => {
        if (el && !el.open) el.showModal();
      }}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
      aria-label="Menu"
      className="m-0 h-dvh max-h-none w-60 max-w-[80vw] border-r border-line bg-panel p-0 text-zinc-200 shadow-2xl backdrop:bg-black/60"
    >
      <nav onClick={(e) => e.target instanceof Element && e.target.closest("a") && onClose()} className={cx(NAV, "flex h-full")}>
        <form method="dialog" className="mb-2 px-4">
          <button type="submit" className="text-sm text-sky-300 hover:underline">Close menu</button>
        </form>
        <NavList route={route} />
      </nav>
    </dialog>
  );
}

function NavList({ route }: { route: Route }) {
  const { snapshot, href } = useApp();
  const others = [...snapshot.types.keys()].filter((t) => !LISTED_TYPES.has(t)).sort();
  return (
    <>
      {NAV_GROUPS.map((group) => (
        <div key={group.title} className="mb-3">
          <div className="px-4 pb-1 text-[10px] font-semibold tracking-widest text-subtle uppercase">{group.title}</div>
          {group.items.filter((item) => isAvailable(item, snapshot)).map((item) => (
            <NavLink key={item.title} href={href(navRoute(item))} active={isActive(item, route)} count={count(item, snapshot)}>
              {item.title}
            </NavLink>
          ))}
        </div>
      ))}
      {others.length > 0 && (
        <details className="mb-3">
          <summary className="cursor-pointer px-4 pb-1 text-[10px] font-semibold tracking-widest text-subtle uppercase hover:text-muted">More</summary>
          {others.map((type) => (
            <NavLink key={type} href={href({ view: "type", type })} active={route.view === "type" && route.type === type} count={snapshot.types.get(type)?.length}>
              {typeTitle(type)}
            </NavLink>
          ))}
        </details>
      )}
    </>
  );
}

function NavLink({ href, active, count, children }: { href: string; active: boolean; count: number | undefined; children: React.ReactNode }) {
  return (
    <a href={href} aria-current={active ? "page" : undefined} className={cx("nav-item mx-2 flex items-center px-2.5 py-1 text-sm", active ? "font-bold" : "text-zinc-300 hover:text-white")}>
      <span className="flex-1 truncate">{children}</span>
      {count !== undefined && <span className={cx("text-[11px] tabular-nums", active ? "text-accent" : "text-subtle")}>{count}</span>}
    </a>
  );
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
