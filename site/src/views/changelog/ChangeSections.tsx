// A version's changes as notes: Added, Changed and Removed, each grouped by data type.
import { useState, type ReactNode } from "react";
import { diffWords, LONG_TEXT, percentChange, type BulkChange, type EntryChange, type TypeChanges, type VersionChanges } from "../../lib/changelog";
import { typeTitle } from "../../lib/catalog";
import type { FieldChange } from "../../lib/diff";
import { cx } from "../../ui/primitives";
import { fieldLabel } from "../detail/links";
import { ListDiffView } from "./ListDiffView";
import { Name } from "./Name";
import { Value } from "./Value";

/** Entries shown per type before "Show more". */
const PREVIEW = 12;

const CATEGORIES = {
  added: { label: "Added", color: "text-emerald-300", icon: "M8 3v10M3 8h10" },
  changed: { label: "Changed", color: "text-accent", icon: "M3 5h8l-2-2M13 11H5l2 2" },
  removed: { label: "Removed", color: "text-rose-300", icon: "M3 8h10" },
} as const;

export function ChangeSections({ changes }: { changes: VersionChanges }) {
  const withAdded = changes.types.filter((t) => t.added.length);
  const withChanged = changes.types.filter((t) => t.bulk.length || t.changed.length);
  const withRemoved = changes.types.filter((t) => t.removed.length);
  const names = (keys: string[]) => <MoreList items={keys.map((key) => <Name key={key} entryKey={key} labels={changes.labels} />)} />;
  return (
    <>
      {withAdded.length > 0 && <Category kind="added">{withAdded.map((t) => <TypeGroup key={t.type} type={t.type}>{names(t.added)}</TypeGroup>)}</Category>}
      {withChanged.length > 0 && <Category kind="changed">{withChanged.map((t) => <ChangedGroup key={t.type} changes={t} labels={changes.labels} />)}</Category>}
      {withRemoved.length > 0 && <Category kind="removed">{withRemoved.map((t) => <TypeGroup key={t.type} type={t.type}>{names(t.removed)}</TypeGroup>)}</Category>}
    </>
  );
}

function Category({ kind, children }: { kind: keyof typeof CATEGORIES; children: ReactNode }) {
  const meta = CATEGORIES[kind];
  return (
    <section>
      <h3 className={cx("mb-2 flex items-center gap-1.5 text-[15px] font-semibold", meta.color)}>
        <svg viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d={meta.icon} />
        </svg>
        {meta.label}
      </h3>
      <div className="space-y-3">{children}</div>
    </section>
  );
}

function TypeGroup({ type, children }: { type: string; children: ReactNode }) {
  return (
    <div>
      <h4 className="mb-1 text-[11px] font-semibold tracking-wide text-subtle uppercase">{typeTitle(type)}</h4>
      {children}
    </div>
  );
}

function ChangedGroup({ changes, labels }: { changes: TypeChanges; labels: Map<string, string> }) {
  const plural = typeTitle(changes.type).toLowerCase();
  return (
    <TypeGroup type={changes.type}>
      {changes.bulk.map((b) => <BulkLine key={b.path} change={b} plural={plural} labels={labels} />)}
      <MoreList items={changes.changed.map((c) => <EntryLine key={c.key} change={c} labels={labels} />)} />
    </TypeGroup>
  );
}

function EntryLine({ change, labels }: { change: EntryChange; labels: Map<string, string> }) {
  const [only] = change.fields;
  if (change.fields.length === 1 && only && !isLongText(only) && !isListChange(only)) {
    return (
      <span className="flex flex-wrap items-center gap-x-1.5">
        <span className="inline-flex items-center">
          <Name entryKey={change.key} labels={labels} />:
        </span>
        <FieldLine field={only} />
      </span>
    );
  }
  return (
    <span>
      <Name entryKey={change.key} labels={labels} />
      <ul className="mt-1 mb-1.5 ml-1 space-y-1.5 border-l border-line pl-3">
        {change.fields.map((f) => <li key={f.path}>{isListChange(f) ? <ListDiffView field={f} labels={labels} /> : <FieldLine field={f} />}</li>)}
      </ul>
    </span>
  );
}

/** A list that grew or shrank: shown item by item rather than as two dumps of the whole list. */
function isListChange(field: FieldChange): field is FieldChange & { before: unknown[]; after: unknown[] } {
  return Array.isArray(field.before) && Array.isArray(field.after);
}

/** Long text changes get their own block under the name instead of running on after it. */
function isLongText({ before, after }: FieldChange): boolean {
  return typeof before === "string" && typeof after === "string" && Math.max(before.length, after.length) >= LONG_TEXT;
}

export function FieldLine({ field }: { field: FieldChange }) {
  const { before, after } = field;
  if (typeof before === "string" && typeof after === "string" && isLongText(field)) {
    return (
      <div className="text-zinc-300">
        <div className="text-[11px] text-muted" title={field.path}>{fieldLabel(field.path)}</div>
        <p className="leading-relaxed"><TextDiff before={before} after={after} /></p>
      </div>
    );
  }
  const pct = percentChange(before, after);
  return (
    <span className="text-zinc-300">
      <span className="text-muted" title={field.path}>{fieldLabel(field.path)}</span> <Value value={field.before} /> <span className="text-faint">→</span> <Value value={field.after} />
      {pct !== null && <span className={cx("ml-1.5 font-mono text-xs", pct > 0 ? "text-emerald-300" : "text-rose-300")}>{pct > 0 ? "+" : ""}{Math.round(pct)}%</span>}
    </span>
  );
}

/** Past this many changed runs the words interleave into nonsense; old and new read better whole. */
const MAX_DIFF_RUNS = 4;
const REMOVED_TEXT ="text-rose-300 line-through decoration-rose-300/60";
const ADDED_TEXT = "rounded-sm bg-emerald-400/10 text-emerald-300";

/** A long text change with the removed words struck out and the added ones highlighted. */
function TextDiff({ before, after }: { before: string; after: string }) {
  const parts = diffWords(before, after);
  if (!parts || parts.filter((p) => p.kind !== "same").length > MAX_DIFF_RUNS) {
    return (
      <>
        <span className={cx("block", REMOVED_TEXT)}>{before}</span>
        <span className={cx("block", ADDED_TEXT)}>{after}</span>
      </>
    );
  }
  return (
    <>
      {parts.map((p, i) => <DiffPart key={i} text={p.text} className={p.kind === "removed" ? REMOVED_TEXT : p.kind === "added" ? ADDED_TEXT : undefined} />)}
    </>
  );
}

/** Styles only the words of a part, so a strike-through or highlight does not run over the spaces around it. */
function DiffPart({ text, className }: { text: string; className: string | undefined }) {
  if (!className) return <>{text}</>;
  const [, lead = "", words = "", trail = ""] = /^(\s*)([\s\S]*?)(\s*)$/.exec(text) ?? [];
  return (
    <>
      {lead}
      <span className={className}>{words}</span>
      {trail}
    </>
  );
}

function BulkLine({ change, plural, labels }: { change: BulkChange; plural: string; labels: Map<string, string> }) {
  const field = <span className="font-medium text-zinc-100" title={change.path}>{fieldLabel(change.path)}</span>;
  const [first] = change.items;
  const summary = {
    "new-field": <>New field {field} on {change.items.length} {plural}</>,
    "dropped-field": <>Field {field} removed from {change.items.length} {plural}</>,
    same: <>{field} <Value value={first?.before} /> <span className="text-faint">→</span> <Value value={first?.after} /> on {change.items.length} {plural}</>,
  }[change.kind];
  const shown = (i: { before: unknown; after: unknown }) => (change.kind === "dropped-field" ? i.before : i.after);
  return (
    <details className="group mb-1 text-[13px] text-zinc-300">
      <summary className="flex cursor-pointer list-none items-start gap-2 hover:text-zinc-100">
        <Bullet />
        <span>{summary} <span className="text-xs text-faint group-open:hidden">(show)</span></span>
      </summary>
      <ul className="mt-1 ml-3 grid gap-x-6 sm:grid-cols-2 gap-y-0.5 border-l border-line pl-3">
        {change.items.map((i) => (
          <li key={i.key} className="flex justify-between gap-2">
            <Name entryKey={i.key} labels={labels} />
            {change.kind !== "same" && <Value value={shown(i)} />}
          </li>
        ))}
      </ul>
    </details>
  );
}

export function MoreList({ items }: { items: ReactNode[] }) {
  const [all, setAll] = useState(false);
  const shown = all ? items : items.slice(0, PREVIEW);
  return (
    <ul className="space-y-0.5">
      {shown.map((item, i) => (
        <li key={i} className="flex items-start gap-2 text-[13px] leading-relaxed text-zinc-300">
          <Bullet />
          <div className="min-w-0">{item}</div>
        </li>
      ))}
      {items.length > PREVIEW && (
        <li>
          <button type="button" onClick={() => setAll(!all)} className="ml-3 text-xs text-sky-300 hover:underline">
            {all ? "Show fewer" : `Show ${items.length - PREVIEW} more`}
          </button>
        </li>
      )}
    </ul>
  );
}

function Bullet() {
  return <span className="mt-[9px] size-1 shrink-0 rounded-full bg-faint" />;
}
