// What changed between two snapshots, computed from their data in the browser.
import { Suspense, use, useState } from "react";
import { getData } from "../lib/api";
import { typeTitle } from "../lib/catalog";
import { diffData, type FieldChange } from "../lib/diff";
import { formatNumber } from "../lib/format";
import { useApp } from "../ui/context";
import { Badge, cx, EmptyState, SearchInput } from "../ui/primitives";
import { EntityLink, fieldLabel } from "./detail/links";

export function PatchNotesView({ from, to }: { from: string | undefined; to: string | undefined }) {
  const { versions, version, go } = useApp();
  const target = to ?? version;
  const targetIndex = versions.findIndex((v) => v.version === target); // versions are newest first
  const base = from ?? versions[targetIndex + 1]?.version ?? versions.find((v) => v.version !== target)?.version;
  if (!base) return <EmptyState title="Only one snapshot">Patch notes need two versions. Run the pipeline again after the game updates.</EmptyState>;
  const pick = (key: "from" | "to", value: string) => go({ view: "patchnotes", from: key === "from" ? value : base, to: key === "to" ? value : target });
  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex flex-wrap items-center gap-3 border-b border-line px-5 py-3">
        <h1 className="text-lg font-semibold text-white">Patch notes</h1>
        <VersionSelect label="From" value={base} onChange={(v) => pick("from", v)} />
        <span className="text-muted">→</span>
        <VersionSelect label="To" value={target} onChange={(v) => pick("to", v)} />
      </header>
      <Suspense fallback={<EmptyState title="Comparing…" />}>
        <Changes key={`${base}-${target}`} base={base} target={target} />
      </Suspense>
    </div>
  );
}

function VersionSelect({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const { versions } = useApp();
  return (
    <label className="flex items-center gap-2 text-xs text-muted">
      {label}
      <select value={value} onChange={(e) => onChange(e.target.value)} className="h-7 rounded-md border border-line bg-panel px-2 text-sm text-zinc-100">
        {versions.map((v) => <option key={v.version} value={v.version}>{v.version}</option>)}
      </select>
    </label>
  );
}

function Changes({ base, target }: { base: string; target: string }) {
  const { snapshot, version } = useApp();
  const before = use(getData(base));
  const after = use(getData(target));
  const [search, setSearch] = useState("");
  const diffs = diffData(before, after);
  const linkable = target === version;
  const needle = search.toLowerCase();
  const totals = diffs.reduce((t, d) => ({ added: t.added + d.added.length, removed: t.removed + d.removed.length, changed: t.changed + d.changed.length }), { added: 0, removed: 0, changed: 0 });
  if (diffs.length === 0) return <EmptyState title="No data changes">{base} and {target} have identical game data.</EmptyState>;
  const entityLink = (key: string) => {
    const entity = linkable ? snapshot.byKey.get(key) : undefined;
    return entity ? <EntityLink entity={entity} /> : <span className="font-mono text-sm">{key}</span>;
  };
  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="flex flex-wrap items-center gap-3 px-5 py-3">
        <Badge tone="good">+{totals.added} added</Badge>
        <Badge tone="bad">−{totals.removed} removed</Badge>
        <Badge tone="accent">{totals.changed} changed</Badge>
        <div className="ml-auto w-72"><SearchInput value={search} onChange={setSearch} placeholder="Filter by name or field" /></div>
      </div>
      {diffs.map((diff) => {
        const changed = diff.changed.filter((c) => !needle || c.key.toLowerCase().includes(needle) || c.fields.some((f) => f.path.toLowerCase().includes(needle)));
        const added = diff.added.filter((k) => k.toLowerCase().includes(needle));
        const removed = diff.removed.filter((k) => k.toLowerCase().includes(needle));
        if (!changed.length && !added.length && !removed.length) return null;
        return (
          <section key={diff.type} className="border-t border-line px-5 py-4">
            <h2 className="mb-3 font-semibold text-white">{typeTitle(diff.type)}</h2>
            {added.length > 0 && <KeyList tone="good" label="Added" keys={added} render={entityLink} />}
            {removed.length > 0 && <KeyList tone="bad" label="Removed" keys={removed} render={(k) => <span className="font-mono text-sm line-through">{k}</span>} />}
            <div className="space-y-3">
              {changed.map((change) => (
                <div key={change.key} className="rounded-lg bg-panel/60 p-3 ring-1 ring-line ring-inset">
                  <div className="mb-2">{entityLink(change.key)}</div>
                  <table className="w-full text-sm">
                    <tbody>
                      {change.fields.map((field) => <ChangeRow key={field.path} field={field} />)}
                    </tbody>
                  </table>
                </div>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}

function KeyList({ tone, label, keys, render }: { tone: "good" | "bad"; label: string; keys: string[]; render: (key: string) => React.ReactNode }) {
  return (
    <div className="mb-3 flex flex-wrap items-center gap-3">
      <Badge tone={tone}>{label}</Badge>
      {keys.map((key) => <span key={key}>{render(key)}</span>)}
    </div>
  );
}

function ChangeRow({ field }: { field: FieldChange }) {
  const delta = typeof field.before === "number" && typeof field.after === "number" ? field.after - field.before : null;
  return (
    <tr className="border-t border-line/40 align-top">
      <td className="w-48 py-1 pr-3 text-xs text-muted" title={field.path}>{fieldLabel(field.path)}</td>
      <td className="py-1 pr-2 text-rose-300/90"><Value value={field.before} /></td>
      <td className="py-1 pr-2 text-muted">→</td>
      <td className="py-1 pr-3 text-emerald-300"><Value value={field.after} /></td>
      <td className={cx("py-1 text-right font-mono text-xs", delta !== null && (delta > 0 ? "text-emerald-400" : "text-rose-400"))}>
        {delta !== null && delta !== 0 ? `${delta > 0 ? "+" : ""}${formatNumber(delta)}` : ""}
      </td>
    </tr>
  );
}

function Value({ value }: { value: unknown }) {
  if (value === undefined || value === null) return <span className="text-muted/60">none</span>;
  if (typeof value === "number") return <span className="font-mono">{formatNumber(value)}</span>;
  if (typeof value === "string") return <span className="whitespace-pre-wrap">{value}</span>;
  return <span className="font-mono text-xs">{JSON.stringify(value)}</span>;
}
