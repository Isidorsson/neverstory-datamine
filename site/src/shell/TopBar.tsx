// Top bar: title, global search, version switcher.
import { navigate, type Route } from "../lib/router";
import { useApp } from "../ui/context";
import { Kbd } from "../ui/primitives";

export function TopBar({ route }: { route: Route }) {
  const { versions, version, href, openPalette } = useApp();
  const latest = versions[0]?.version;
  return (
    <header className="flex h-12 shrink-0 items-center gap-4 border-b border-line bg-panel/60 px-4">
      <a href={href({ view: "overview" })} className="flex items-center gap-2 font-semibold text-white">
        <span className="grid size-6 place-items-center rounded-md bg-accent text-xs font-bold text-black">N</span>
        Neverstory <span className="font-normal text-muted">datamine</span>
      </a>
      <button type="button" onClick={openPalette} className="ml-4 flex h-8 w-full max-w-md items-center gap-2 rounded-md border border-line bg-surface px-3 text-sm text-muted hover:border-accent/40 hover:text-zinc-200">
        Search everything…
        <span className="ml-auto flex gap-1"><Kbd>Ctrl</Kbd><Kbd>K</Kbd></span>
      </button>
      <label className="ml-auto flex items-center gap-2 text-xs text-muted">
        Version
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
