// Side-by-side comparison of the checked rows, with differences highlighted.
import { useState } from "react";
import { ignoredFields } from "../lib/catalog";
import { flatten } from "../lib/diff";
import { humanize } from "../lib/format";
import type { Entity } from "../lib/model";
import { useApp } from "../ui/context";
import { AssetImage, Button, cx, rarityClass } from "../ui/primitives";
import { imageUrl, ValueView } from "../ui/values";

export function CompareDialog({ entities, onClose }: { entities: Entity[]; onClose: () => void }) {
  const { snapshot, href, entityRoute } = useApp();
  const [onlyDifferences, setOnlyDifferences] = useState(true);
  const flat = entities.map((e) => flatten(e.record));
  const paths = [...new Set(flat.flatMap((f) => [...f.keys()]))];
  const differs = (path: string) => new Set(flat.map((f) => JSON.stringify(f.get(path)))).size > 1;
  const unused = (path: string) => entities.every((e) => ignoredFields(e.type, e.record).has(path));
  const shownPaths = paths.filter((p) => p !== "m_Name" && !unused(p) && (!onlyDifferences || differs(p)));
  return (
    <dialog
      ref={(el) => {
        if (el && !el.open) el.showModal();
      }}
      onClose={onClose}
      className="m-auto max-h-[85vh] w-[min(90vw,72rem)] overflow-hidden rounded-xl border border-line bg-panel p-0 text-zinc-200 shadow-2xl backdrop:bg-black/60"
    >
      <div className="flex items-center gap-3 border-b border-line px-5 py-3">
        <h2 className="font-semibold text-white">Compare {entities.length}</h2>
        <label className="flex items-center gap-2 text-xs text-muted">
          <input type="checkbox" checked={onlyDifferences} onChange={(e) => setOnlyDifferences(e.target.checked)} className="accent-accent" />
          Only fields that differ
        </label>
        <span className="text-xs text-muted">{shownPaths.length} fields</span>
        <form method="dialog" className="ml-auto">
          <Button>Close</Button>
        </form>
      </div>
      <div className="max-h-[calc(85vh-3.5rem)] overflow-auto">
        <table className="w-full border-separate border-spacing-0 text-sm">
          <thead className="sticky top-0 z-10 bg-panel">
            <tr>
              <th className="w-48 border-b border-line" />
              {entities.map((entity) => (
                <th key={entity.key} className="border-b border-line px-3 py-2 text-left font-medium">
                  <a href={href(entityRoute(entity))} className={cx("flex items-center gap-2", rarityClass(entity.record.rarity))}>
                    <AssetImage src={entity.icon ? imageUrl(snapshot.assets.url, entity.icon) : null} alt="" size={28} />
                    {entity.label}
                  </a>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shownPaths.map((path) => (
              <tr key={path} className={cx(differs(path) && "bg-accent/5")}>
                <td className="border-b border-line/50 px-3 py-1.5 text-xs text-muted" title={path}>{path.includes(".") ? `${humanize(path.split(".")[0] ?? "")} › ${humanize(path)}` : humanize(path)}</td>
                {entities.map((entity, i) => (
                  <td key={entity.key} className="border-b border-line/50 px-3 py-1.5">
                    <ValueView value={flat[i]?.get(path)} owner={{ className: entity.type, path }} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </dialog>
  );
}
