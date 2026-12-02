// Root: load the version list and the chosen snapshot, then render the shell for the current route.
import { Component, Suspense, use, useState, type ReactNode } from "react";
import { getSnapshot, getVersions } from "./lib/api";
import { pageTitle } from "./lib/pageTitle";
import { useAppLocation, type Route } from "./lib/router";
import type { VersionEntry } from "./lib/schemas";
import { CommandPalette } from "./shell/CommandPalette";
import { MenuDrawer, Sidebar } from "./shell/Sidebar";
import { TopBar } from "./shell/TopBar";
import { AppProvider, makeApp } from "./ui/context";
import { useDocumentTitle, useHotkeys } from "./ui/hooks";
import { EmptyState } from "./ui/primitives";
import { EnchantingView } from "./views/EnchantingView";
import { GalleryView } from "./views/GalleryView";
import { LevelingView } from "./views/LevelingView";
import { OverviewView } from "./views/OverviewView";
import { QuestChainsView } from "./views/QuestChainsView";
import { ChangelogView } from "./views/changelog/ChangelogView";
import { ScenesView } from "./views/scenes/ScenesView";
import { DamageCompareView } from "./views/skills/DamageCompareView";
import { SkillsView } from "./views/skills/SkillsView";
import { TypeView } from "./views/TypeView";
import { WorldMapView } from "./views/WorldMapView";

export function App() {
  return (
    <ErrorBoundary>
      <Suspense fallback={<Loading />}>
        <Root />
      </Suspense>
    </ErrorBoundary>
  );
}

function Root() {
  const versions = use(getVersions());
  const location = useAppLocation();
  const version = versions.some((v) => v.version === location.version) ? location.version : versions[0]?.version;
  if (!version) {
    return <EmptyState title="No snapshots yet">Run mine.ps1 in the datamine folder, then reload.</EmptyState>;
  }
  return <Shell versions={versions} version={version} route={location.route} />;
}

type ShellProps = { versions: VersionEntry[]; version: string; route: Route };

function Shell({ versions, version, route }: ShellProps) {
  const snapshot = use(getSnapshot(version));
  const [paletteOpen, setPaletteOpen] = useState(false);
  // The page the menu was opened on: leaving that page closes it.
  const page = JSON.stringify(route);
  const [menuPage, setMenuPage] = useState<string | null>(null);
  if (menuPage !== null && menuPage !== page) setMenuPage(null);
  const menuOpen = menuPage === page;
  const closeMenu = () => setMenuPage(null);
  useHotkeys([{ key: "k", ctrl: true, allowInInput: true, handler: () => setPaletteOpen((open) => !open) }]);
  useDocumentTitle(pageTitle(route, snapshot));
  const app = makeApp(snapshot, versions, () => setPaletteOpen(true));
  return (
    <AppProvider value={app}>
      <div className="flex h-full flex-col">
        <TopBar route={route} onMenu={() => setMenuPage(page)} />
        <div className="flex min-h-0 flex-1">
          <Sidebar route={route} />
          <main className="min-w-0 flex-1">
            <RouteView route={route} />
          </main>
        </div>
      </div>
      {menuOpen && <MenuDrawer route={route} onClose={closeMenu} />}
      {paletteOpen && <CommandPalette onClose={() => setPaletteOpen(false)} />}
    </AppProvider>
  );
}

function RouteView({ route }: { route: Route }) {
  switch (route.view) {
    case "type":
      return <TypeView key={route.type} type={route.type} selectedKey={route.key} />;
    case "scenes":
      return <ScenesView sceneName={route.scene} />;
    case "worldmap":
      return <WorldMapView />;
    case "gallery":
      return <GalleryView key={route.folder} folder={route.folder} file={route.file} />;
    case "changelog":
      return <ChangelogView from={route.from} to={route.to} />;
    case "skills":
      return <SkillsView query={route.build} />;
    case "damage":
      return <DamageCompareView />;
    case "leveling":
      return <LevelingView />;
    case "enchanting":
      return <EnchantingView />;
    case "quests":
      return <QuestChainsView />;
    case "overview":
      return <OverviewView />;
  }
}

function Loading() {
  return (
    <div className="flex h-full items-center justify-center gap-3 text-sm text-muted">
      <span className="size-4 animate-spin rounded-full border-2 border-line border-t-accent" />
      Loading snapshot…
    </div>
  );
}

class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <EmptyState title="Something went wrong loading the data">
        <pre className="mt-2 text-left font-mono text-[11px] whitespace-pre-wrap text-rose-300">{this.state.error.message}</pre>
        <button type="button" className="mt-3 text-accent" onClick={() => location.reload()}>Reload</button>
      </EmptyState>
    );
  }
}
