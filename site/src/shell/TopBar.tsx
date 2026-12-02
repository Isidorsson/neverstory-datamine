// Top bar: title, global search, version switcher.
import { navigate, type Route } from "../lib/router";
import { useApp } from "../ui/context";
import { Kbd } from "../ui/primitives";

export function TopBar({ route, onMenu }: { route: Route; onMenu: () => void }) {
  const { versions, version, href, openPalette } = useApp();
  const latest = versions[0]?.version;
  return (
    <header className="flex h-12 shrink-0 items-center gap-2 border-b border-line bg-panel/60 px-3 sm:gap-4 sm:px-4">
      <button type="button" onClick={onMenu} aria-haspopup="dialog" aria-label="Menu" className="grid size-8 shrink-0 place-items-center rounded-md text-zinc-200 hover:bg-raised lg:hidden">
        <svg viewBox="0 0 20 20" className="size-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden>
          <path d="M3 5h14M3 10h14M3 15h14" />
        </svg>
      </button>
      <a href={href({ view: "overview" })} className="flex shrink-0 items-center gap-2 font-semibold text-white" aria-label="Neverstory wiki, overview">
        <span className="grid size-6 place-items-center rounded-md bg-accent text-xs font-bold text-black">N</span>
        <span className="hidden sm:inline">Neverstory <span className="font-normal text-muted">wiki</span></span>
      </a>
      <button type="button" onClick={openPalette} className="flex h-8 w-full min-w-0 max-w-md items-center gap-2 sm:ml-4 rounded-md border border-line bg-surface px-3 text-sm text-muted hover:border-accent/40 hover:text-zinc-200">
        <span className="truncate">Search<span className="max-sm:hidden"> everything</span>…</span>
        <span className="ml-auto hidden gap-1 md:flex"><Kbd>Ctrl</Kbd><Kbd>K</Kbd></span>
      </button>
      <label className="ml-auto flex shrink-0 items-center gap-2 text-xs text-muted">
        <span className="max-md:sr-only">Version</span>
        <select
          value={version}
          onChange={(e) => navigate(route, e.target.value === latest ? null : e.target.value)}
          className="h-7 rounded-md border border-line bg-surface px-2 text-sm text-zinc-100"
        >
          {versions.map((v) => (
            <option key={v.version} value={v.version}>
              {v.version}{v.version === latest ? " (latest)" : ""}
            </option>
          ))}
        </select>
      </label>
    </header>
  );
}
