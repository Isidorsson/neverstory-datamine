// Scene browser: list of scenes, a top-down map, placed objects with their components, props and hierarchy.
import { useState } from "react";
import { sceneTreeUrl } from "../../lib/api";
import { collectRefs } from "../../lib/refs";
import type { Placed, Scene } from "../../lib/schemas";
import { useApp } from "../../ui/context";
import { BackLink, Badge, buttonClass, cx, EmptyState, SearchInput, Section } from "../../ui/primitives";
import { FieldList } from "../../ui/values";
import { EntityLink } from "../detail/links";
import { categorize, CATEGORY_STYLE, SceneMap, type Category } from "./SceneMap";

export function ScenesView({ sceneName }: { sceneName: string | undefined }) {
  const { snapshot, href } = useApp();
  const [filter, setFilter] = useState("");
  const scenes = snapshot.scenes;
  if (scenes.length === 0) return <EmptyState title="No scenes in this snapshot">Run the scenes step of the pipeline for this version.</EmptyState>;
  const scene = scenes.find((s) => s.scene === sceneName);
  const listed = scenes.filter((s) => s.scene.toLowerCase().includes(filter.toLowerCase()));
  return (
    <div className="flex h-full min-h-0">
      <nav className={cx("w-full shrink-0 flex-col border-line md:flex md:w-64 md:border-r", scene ? "hidden" : "flex")}>
        <div className="p-3">
          <SearchInput value={filter} onChange={setFilter} placeholder="Filter scenes" />
        </div>
        <ul className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
          {listed.map((s) => (
            <li key={s.scene}>
              <a href={href({ view: "scenes", scene: s.scene })} className={cx("flex items-center gap-2 rounded-md px-2.5 py-1.5 text-sm", s.scene === sceneName ? "bg-accent/15 text-accent" : "text-zinc-300 hover:bg-raised")}>
                <span className="flex-1 truncate">{s.scene.replace(/_/g, " ")}</span>
                <span className="text-[11px] text-muted">{s.placed.filter((p) => categorize(p) === "enemy").length || ""}</span>
              </a>
            </li>
          ))}
        </ul>
      </nav>
      <div className={cx("min-w-0 flex-1 overflow-y-auto", !scene && "max-md:hidden")}>
        {scene && <BackLink href={href({ view: "scenes" })}>Scenes</BackLink>}
        {scene ? <SceneDetail key={scene.scene} scene={scene} /> : <EmptyState title="Pick a scene">The number next to each scene is how many enemies are placed in it.</EmptyState>}
      </div>
    </div>
  );
}

function SceneDetail({ scene }: { scene: Scene }) {
  const { snapshot, href, version } = useApp();
  const [shown, setShown] = useState<Set<Category>>(new Set(["enemy", "npc", "exit", "interactive"]));
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [tree, setTree] = useState<string | null>(null);
  const room = (snapshot.types.get("RoomDefinition") ?? []).find((r) => r.record.scenePath === scene.unity_path);
  const definitionOf = (p: Placed) => {
    for (const data of Object.values(p.components)) {
      for (const { ref, path } of collectRefs(data)) {
        if (path === "definition" && ref.kind === "MonoBehaviour") return snapshot.byKey.get(ref.name);
      }
    }
    return undefined;
  };
  const labelOf = (p: Placed) => definitionOf(p)?.label ?? p.path.split("/").at(-1) ?? p.path;
  const selected = scene.placed.find((p) => p.path === selectedPath);
  const selectedDefinition = selected ? definitionOf(selected) : undefined;
  const rows = scene.placed.filter((p) => shown.has(categorize(p)) && `${labelOf(p)} ${p.path} ${Object.keys(p.components).join(" ")}`.toLowerCase().includes(search.toLowerCase()));
  const counts = new Map<Category, number>();
  for (const p of scene.placed) counts.set(categorize(p), (counts.get(categorize(p)) ?? 0) + 1);
  const toggle = (category: Category) =>
    setShown((current) => {
      const next = new Set(current);
      if (next.has(category)) next.delete(category);
      else next.add(category);
      return next;
    });
  const loadTree = async () => {
    if (tree !== null) return;
    try {
      const response = await fetch(sceneTreeUrl(version, scene.scene));
      setTree(response.ok ? await response.text() : `Could not load (HTTP ${response.status})`);
    } catch (error) {
      setTree(`Could not load: ${String(error)}`);
    }
  };
  return (
    <div>
      <header className="flex flex-wrap items-baseline gap-3 px-5 pt-4 pb-3">
        <h1 className="text-lg font-semibold text-white">{scene.scene.replace(/_/g, " ")}</h1>
        <span className="font-mono text-xs text-muted">{scene.unity_path}</span>
        {room && <a href={href({ view: "type", type: "RoomDefinition", key: room.key })} className="text-sm text-sky-300 hover:underline">Room: {room.label}</a>}
        <span className="ml-auto text-xs text-muted">{scene.object_count} objects · {scene.placed.length} with game logic</span>
      </header>
      <div className="flex flex-wrap gap-1.5 px-5 pb-2">
        {(Object.keys(CATEGORY_STYLE) as Category[]).map((category) => (
          <button key={category} type="button" onClick={() => toggle(category)} aria-pressed={shown.has(category)} className={cx(buttonClass(shown.has(category) ? "secondary" : "ghost"), !shown.has(category) && "text-subtle line-through")}>
            <span className="size-2 rounded-full" style={{ background: CATEGORY_STYLE[category].color }} />
            {CATEGORY_STYLE[category].label} <span className="text-muted">{counts.get(category) ?? 0}</span>
          </button>
        ))}
      </div>
      <div className="mx-5 h-[26rem] overflow-hidden rounded-lg border border-line bg-void">
        <SceneMap placed={scene.placed} shown={shown} selected={selectedPath} labelOf={labelOf} onSelect={setSelectedPath} />
      </div>
      {selected && (
        <Section title={labelOf(selected)} actions={<button type="button" className="text-xs text-muted hover:text-white" onClick={() => setSelectedPath(null)}>Close</button>}>
          <p className="mb-2 font-mono text-[11px] text-muted">{selected.path} · ({selected.position.join(", ")}){selected.active ? "" : " · inactive"}</p>
          {selectedDefinition && <div className="mb-3"><EntityLink entity={selectedDefinition} size={28} /></div>}
          <div className="space-y-3">
            {Object.entries(selected.components).map(([name, data]) => (
              <div key={name}>
                <div className="mb-1 text-xs font-medium text-accent/90">{name}</div>
                <FieldList record={data} owner={{ className: name, path: "" }} hideEmpty />
              </div>
            ))}
          </div>
        </Section>
      )}
      <Section title="Placed objects" count={rows.length} actions={<div className="w-56"><SearchInput value={search} onChange={setSearch} placeholder="Filter" /></div>}>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <tbody>
              {rows.map((p, index) => (
                <tr key={`${p.path}#${index}`} onClick={() => setSelectedPath(p.path)} className={cx("cursor-pointer border-t border-line/50", p.path === selectedPath ? "bg-accent/10" : "hover:bg-raised/50")}>
                  <td className="py-1 pr-2"><span className="inline-block size-2 rounded-full" style={{ background: CATEGORY_STYLE[categorize(p)].color }} /></td>
                  <td className="py-1 pr-3 font-medium text-zinc-100">{labelOf(p)}{!p.active && <Badge tone="bad">inactive</Badge>}</td>
                  <td className="max-w-64 truncate py-1 pr-3 font-mono text-[11px] text-muted" title={p.path}>{p.path}</td>
                  <td className="py-1 pr-3 text-xs text-muted">{Object.keys(p.components).join(", ")}</td>
                  <td className="py-1 text-right font-mono text-[11px] text-muted">{p.position.map((v) => v.toFixed(1)).join(", ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
      <Section title="Props" count={Object.keys(scene.props).length}>
        <div className="flex flex-wrap gap-1.5">
          {Object.entries(scene.props).slice(0, 80).map(([mesh, count]) => (
            <Badge key={mesh} title={mesh}>{mesh.replace(/^Mesh:/, "")} ×{count}</Badge>
          ))}
        </div>
      </Section>
      <Section title="Hierarchy">
        <details onToggle={(e) => e.currentTarget.open && void loadTree()}>
          <summary className="cursor-pointer text-xs text-muted hover:text-white">Show the full object tree</summary>
          <pre className="mt-2 max-h-[32rem] overflow-auto rounded-md bg-surface p-3 font-mono text-[11px] leading-relaxed text-zinc-300">{tree ?? "Loading…"}</pre>
        </details>
      </Section>
    </div>
  );
}
