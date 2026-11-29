// A version's changes outside the data: settings on scene objects, and the code files that were worked on.
import type { ReactNode } from "react";
import type { ClientChanges, CodeArea, CodeFile, SettingChange } from "../../lib/clientChanges";
import { cx } from "../../ui/primitives";
import { FieldLine, MoreList } from "./ChangeSections";

const SECTIONS = {
  settings: { label: "Settings", color: "text-sky-300", icon: "M3 4h10M3 8h10M3 12h10M6 2.5v3M10 6.5v3M5 10.5v3" },
  code: { label: "Code being worked on", color: "text-violet-300", icon: "M6 4 2 8l4 4M10 4l4 4-4 4" },
} as const;

export function ClientChangeSections({ changes }: { changes: ClientChanges }) {
  return (
    <>
      {changes.settings.length > 0 && (
        <Section kind="settings" note="Values set on objects in the game's scenes, such as the player's combat numbers.">
          {changes.settings.map((s) => <SettingGroup key={`${s.scene}/${s.object}`} change={s} />)}
        </Section>
      )}
      {changes.code.length > 0 && (
        <Section kind="code" note="Game code files that changed, by area. It shows where work happened, not what it does.">
          {changes.code.map((a) => <AreaGroup key={a.area} area={a} />)}
        </Section>
      )}
    </>
  );
}

function Section({ kind, note, children }: { kind: keyof typeof SECTIONS; note: string; children: ReactNode }) {
  const meta = SECTIONS[kind];
  return (
    <section>
      <h3 className={cx("flex items-center gap-1.5 text-[15px] font-semibold", meta.color)}>
        <svg viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d={meta.icon} />
        </svg>
        {meta.label}
      </h3>
      <p className="mb-2 text-xs text-faint">{note}</p>
      <div className="space-y-3">{children}</div>
    </section>
  );
}

function SettingGroup({ change }: { change: SettingChange }) {
  return (
    <div>
      <h4 className="mb-1 text-[11px] font-semibold tracking-wide text-subtle uppercase">
        {change.object} <span className="font-normal text-faint normal-case">in {change.scene}</span>
      </h4>
      <MoreList items={change.fields.map((f) => <FieldLine key={f.path} field={f} />)} />
    </div>
  );
}

function AreaGroup({ area }: { area: CodeArea }) {
  return (
    <div>
      <h4 className="mb-1 flex items-baseline gap-2 text-[11px] font-semibold tracking-wide text-subtle uppercase">
        {area.area} <LineCounts added={area.added} removed={area.removed} />
      </h4>
      <MoreList items={area.files.map((f) => <FileLine key={f.path} file={f} />)} />
    </div>
  );
}

function FileLine({ file }: { file: CodeFile }) {
  return (
    <span className="flex flex-wrap items-baseline gap-x-2" title={file.path}>
      <span className="font-mono text-zinc-200">{file.name}</span>
      {file.status !== "changed" && <span className={cx("text-xs", file.status === "added" ? "text-emerald-300" : "text-rose-300")}>{file.status === "added" ? "new file" : "removed"}</span>}
      <LineCounts added={file.added} removed={file.removed} />
    </span>
  );
}

function LineCounts({ added, removed }: { added: number; removed: number }) {
  return (
    <span className="font-mono text-xs font-normal tracking-normal" title="Lines added and removed">
      <span className="text-emerald-300">+{added}</span> <span className="text-rose-300">−{removed}</span>
    </span>
  );
}
