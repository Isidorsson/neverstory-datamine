// Root: load the version list and the chosen snapshot, then render the shell for the current route.
import { Component, Suspense, use, useState, type ReactNode } from "react";
import { getSnapshot, getVersions } from "./lib/api";
import { useAppLocation, type Route } from "./lib/router";
import { CommandPalette } from "./shell/CommandPalette";
import { Sidebar } from "./shell/Sidebar";
import { TopBar } from "./shell/TopBar";
import { AppProvider, makeApp } from "./ui/context";
import { useHotkeys } from "./ui/hooks";
import { EmptyState } from "./ui/primitives";
import { GalleryView } from "./views/GalleryView";
import { OverviewView } from "./views/OverviewView";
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
  const [paletteOpen, setPaletteOpen] = useState(false);
  useHotkeys([{ key: "k", ctrl: true, allowInInput: true, handler: () => setPaletteOpen((open) => !open) }]);
  const version = versions.some((v) => v.version === location.version) ? location.version : versions[0]?.version;
  if (!version) {
    return <EmptyState title="No snapshots yet">Run mine.ps1 in the datamine folder, then reload.</EmptyState>;
  }
  const snapshot = use(getSnapshot(version));
  const app = makeApp(snapshot, versions, () => setPaletteOpen(true));
  return (
    <AppProvider value={app}>
      <div className="flex h-full flex-col">
        <TopBar route={location.route} />
        <div className="flex min-h-0 flex-1">
          <Sidebar route={location.route} />
          <main className="min-w-0 flex-1">
            <RouteView route={location.route} />
          </main>
        </div>
      </div>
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
