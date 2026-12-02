// Landing page: build info, what's in the snapshot, shortcuts.
import { NAV_GROUPS, typeTitle } from "../lib/catalog";
import { useApp } from "../ui/context";
import { Badge, Kbd } from "../ui/primitives";

export function OverviewView() {
  const { snapshot, href, openPalette } = useApp();
  const game = snapshot.entry.manifest.game;
  const typeItems = NAV_GROUPS.flatMap((g) => g.items.flatMap((i) => (i.kind === "type" ? [i] : [])));
  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-5xl px-4 py-6 md:px-8 md:py-10">
        <p className="text-xs font-semibold tracking-widest text-accent uppercase">Unofficial Neverstory Wiki</p>
        <h1 className="mt-2 text-3xl font-semibold text-white">Items, enemies, quests and maps from the game</h1>
        <div className="mt-3 flex flex-wrap gap-2 text-xs">
          <Badge tone="info">Version {snapshot.version}</Badge>
          {game?.unity_version && <Badge>Unity {game.unity_version}</Badge>}
          {game?.build_guid && <Badge title="Unity build GUID">build {game.build_guid.slice(0, 8)}</Badge>}
          {snapshot.assets.sourceVersion && snapshot.assets.sourceVersion !== snapshot.version && <Badge tone="info">media from {snapshot.assets.sourceVersion}</Badge>}
          {!snapshot.typeInfo.available && <Badge tone="bad">no schema: enums show as numbers</Badge>}
        </div>
        {snapshot.entry.manifest.note && <p className="mt-3 max-w-2xl text-sm text-muted">{snapshot.entry.manifest.note}</p>}

        <button type="button" onClick={openPalette} className="mt-8 flex w-full max-w-xl items-center gap-3 rounded-xl border border-line bg-panel px-4 py-3 text-left text-sm text-muted hover:border-accent/40 hover:text-zinc-200">
          Search every item, enemy, quest, NPC and scene…
          <span className="ml-auto flex gap-1"><Kbd>Ctrl</Kbd><Kbd>K</Kbd></span>
        </button>

        <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {typeItems.map((item) => {
            const count = snapshot.types.get(item.type)?.length ?? 0;
            return (
              <a key={item.type} href={href({ view: "type", type: item.type })} className="rounded-xl border border-line bg-panel/60 px-4 py-3 hover:border-accent/40 hover:bg-panel">
                <div className="text-2xl font-semibold text-white tabular-nums">{count}</div>
                <div className="text-sm text-muted">{typeTitle(item.type)}</div>
              </a>
            );
          })}
          <a href={href({ view: "scenes" })} className="rounded-xl border border-line bg-panel/60 px-4 py-3 hover:border-accent/40 hover:bg-panel">
            <div className="text-2xl font-semibold text-white tabular-nums">{snapshot.scenes.length}</div>
            <div className="text-sm text-muted">Scenes</div>
          </a>
          <a href={href({ view: "gallery", folder: "sprites" })} className="rounded-xl border border-line bg-panel/60 px-4 py-3 hover:border-accent/40 hover:bg-panel">
            <div className="text-2xl font-semibold text-white tabular-nums">{[...snapshot.assets.folders.values()].reduce((n, e) => n + e.length, 0)}</div>
            <div className="text-sm text-muted">Media files</div>
          </a>
        </div>

        <h2 className="mt-10 mb-3 text-sm font-semibold text-white">Shortcuts</h2>
        <dl className="grid max-w-xl grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
          <dt><Kbd>Ctrl</Kbd> <Kbd>K</Kbd></dt><dd className="text-muted">Search everything</dd>
          <dt><Kbd>/</Kbd></dt><dd className="text-muted">Focus the table search</dd>
          <dt><Kbd>↑</Kbd> <Kbd>↓</Kbd> or <Kbd>j</Kbd> <Kbd>k</Kbd></dt><dd className="text-muted">Move through rows</dd>
          <dt><Kbd>Esc</Kbd></dt><dd className="text-muted">Leave the search, then close the detail panel</dd>
        </dl>
        <h2 className="mt-8 mb-3 text-sm font-semibold text-white">Search syntax</h2>
        <p className="max-w-2xl text-sm text-muted">
          Words match any field. Add conditions with a field name or column label: <code className="text-zinc-300">level&gt;=10</code>,{" "}
          <code className="text-zinc-300">slot:mainhand</code>, <code className="text-zinc-300">rarity=Legendary</code>,{" "}
          <code className="text-zinc-300">critchance&gt;5%</code>. Column headers also have menus to sort and filter by value or range.
        </p>
      </div>
    </div>
  );
}
