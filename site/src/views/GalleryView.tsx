// Media browser: image grid for sprites and textures, file list with preview for meshes, fonts and text.
import { useState } from "react";
import { ASSET_FOLDERS, type AssetFolder, type Entity } from "../lib/model";
import { collectRefs } from "../lib/refs";
import type { AssetEntry } from "../lib/schemas";
import { useApp } from "../ui/context";
import { usePersistentState } from "../ui/hooks";
import { BackLink, Badge, Button, buttonClass, cx, EmptyState, SearchInput, Section } from "../ui/primitives";
import { EntityLink } from "./detail/links";

const IMAGE_FOLDERS = new Set<AssetFolder>(["sprites", "textures"]);
const isSize = (v: unknown): v is number => typeof v === "number" && v >= 48 && v <= 320;

function isFolder(value: string): value is AssetFolder {
  return (ASSET_FOLDERS as readonly string[]).includes(value);
}

export function GalleryView({ folder, file }: { folder: string; file: string | undefined }) {
  const { snapshot, href } = useApp();
  const [search, setSearch] = useState("");
  const [size, setSize] = usePersistentState("gallerySize", 112, isSize);
  if (!isFolder(folder)) return <EmptyState title={`Unknown folder ${folder}`} />;
  const entries = snapshot.assets.folders.get(folder) ?? [];
  if (entries.length === 0) return <EmptyState title={`No ${folder} exported`}>Run the assets step of the pipeline.</EmptyState>;
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = entries.filter((e) => words.every((w) => e.name.toLowerCase().includes(w))).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  const selected = entries.find((e) => e.file === file);
  const isImage = IMAGE_FOLDERS.has(folder);
  const sourceNote = snapshot.assets.sourceVersion !== snapshot.version ? ` · from ${snapshot.assets.sourceVersion}` : "";
  return (
    <div className="flex h-full min-h-0">
      <div className={cx("flex min-w-0 flex-1 flex-col", selected && "max-md:hidden")}>
        <div className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-2.5">
          <h1 className="text-lg font-semibold text-white capitalize">{folder}</h1>
          <div className="flex min-w-40 flex-1">
            <SearchInput value={search} onChange={setSearch} placeholder={`Search ${entries.length} ${folder}`} />
          </div>
          <span className="text-xs whitespace-nowrap text-muted">{shown.length} shown{sourceNote}</span>
          {isImage && (
            <label className="flex items-center gap-2 text-xs text-muted">
              Size
              <input type="range" min={48} max={320} step={16} value={size} onChange={(e) => setSize(Number(e.target.value))} className="w-24 accent-accent" />
            </label>
          )}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          {isImage ? (
            <div className="grid gap-3" style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${size}px, 1fr))` }}>
              {shown.map((entry) => (
                <a key={entry.file} href={href({ view: "gallery", folder, file: entry.file })} title={entry.name} className={cx("group rounded-lg p-1.5 ring-1 ring-inset", entry.file === file ? "bg-accent/10 ring-accent/60" : "ring-transparent hover:bg-raised hover:ring-line")}>
                  <div className="checkerboard flex aspect-square items-center justify-center overflow-hidden rounded-md">
                    <img src={snapshot.assets.fileUrl(folder, entry.file)} alt={entry.name} loading="lazy" decoding="async" className="max-h-full max-w-full object-contain" />
                  </div>
                  <div className="mt-1 truncate text-center text-[11px] text-muted group-hover:text-zinc-200">{entry.name}</div>
                </a>
              ))}
            </div>
          ) : (
            <ul className="divide-y divide-line/60 text-sm">
              {shown.map((entry) => (
                <li key={entry.file}>
                  <a href={href({ view: "gallery", folder, file: entry.file })} className={cx("flex items-center gap-3 px-2 py-1.5", entry.file === file ? "bg-accent/10 text-accent" : "hover:bg-raised")}>
                    <span className="flex-1 truncate">{entry.name}</span>
                    <span className="font-mono text-[11px] text-muted">{entry.file}</span>
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      <aside className={cx("w-full overflow-y-auto border-line bg-panel/40 md:block md:w-[min(30rem,38vw)] md:shrink-0 md:border-l", !selected && "hidden")}>
        <BackLink href={href({ view: "gallery", folder })}><span className="capitalize">{folder}</span></BackLink>
        {selected ? <AssetDetail key={selected.file} folder={folder} entry={selected} /> : <EmptyState title="Pick a file">Images open here at full size with the entities that use them.</EmptyState>}
      </aside>
    </div>
  );
}

function AssetDetail({ folder, entry }: { folder: AssetFolder; entry: AssetEntry }) {
  const { snapshot } = useApp();
  const [dimensions, setDimensions] = useState<string | null>(null);
  const [text, setText] = useState<string | null>(null);
  const url = snapshot.assets.fileUrl(folder, entry.file);
  const users = usersOf(snapshot.byKey, entry.name);
  const loadText = async () => {
    try {
      const response = await fetch(url);
      const body = await response.text();
      setText(body.length > 200_000 ? `${body.slice(0, 200_000)}\n… (truncated)` : body);
    } catch (error) {
      setText(`Could not load: ${String(error)}`);
    }
  };
  return (
    <div>
      <div className="px-5 pt-5 pb-4">
        <h2 className="text-lg font-semibold break-all text-white">{entry.name}</h2>
        <p className="mt-1 font-mono text-[11px] text-muted">{entry.asset}{dimensions && ` · ${dimensions}`}</p>
        <div className="mt-3 flex gap-1.5">
          <a href={url} download={entry.file} className={buttonClass()}>Download</a>
          <a href={url} target="_blank" rel="noreferrer" className={buttonClass()}>Open in new tab</a>
        </div>
      </div>
      {IMAGE_FOLDERS.has(folder) && (
        <div className="checkerboard mx-5 flex items-center justify-center rounded-lg p-2 ring-1 ring-line">
          <img src={url} alt={entry.name} onLoad={(e) => setDimensions(`${e.currentTarget.naturalWidth} × ${e.currentTarget.naturalHeight}`)} className="max-h-[60vh] max-w-full object-contain" />
        </div>
      )}
      {(folder === "text" || folder === "meshes") && (
        <Section title="Contents">
          {text === null ? <Button onClick={() => void loadText()}>Load preview</Button> : <pre className="max-h-[60vh] overflow-auto rounded-md bg-surface p-3 font-mono text-[11px] text-zinc-300">{text}</pre>}
        </Section>
      )}
      {folder === "fonts" && (
        <Section title="Preview">
          <FontPreview name={entry.name} url={url} />
        </Section>
      )}
      {users.length > 0 && (
        <Section title="Used by" count={users.length}>
          <ul className="space-y-1.5 text-sm">
            {users.map(({ entity, path }) => (
              <li key={`${entity.key}-${path}`} className="flex items-center gap-2">
                <EntityLink entity={entity} />
                <Badge>{path}</Badge>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </div>
  );
}

function usersOf(byKey: Map<string, Entity>, assetName: string): { entity: Entity; path: string }[] {
  const users: { entity: Entity; path: string }[] = [];
  for (const entity of new Set(byKey.values())) {
    for (const { ref, path } of collectRefs(entity.record)) {
      if (ref.kind !== "MonoBehaviour" && ref.name === assetName) users.push({ entity, path });
    }
  }
  return users;
}

function FontPreview({ name, url }: { name: string; url: string }) {
  const family = `preview-${name.replace(/[^\w]/g, "")}`;
  return (
    <>
      <style>{`@font-face { font-family: "${family}"; src: url("${url}"); }`}</style>
      <p style={{ fontFamily: `"${family}", sans-serif` }} className="text-2xl leading-snug text-zinc-100">
        The tide brings in new shells every morning.
        <br />
        ABCDEFGHIJKLM nopqrstuvwxyz 0123456789
      </p>
    </>
  );
}
