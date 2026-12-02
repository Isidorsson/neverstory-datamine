// One version in the changelog: its details pinned on the left, its changes since the version before on the right.
import { Suspense, use, useMemo } from "react";
import { getData, getVersionDiff } from "../../lib/api";
import { capturedAt, filterChanges, versionChanges } from "../../lib/changelog";
import { clientChanges, filterClientChanges, hasClientChanges, type ClientChanges } from "../../lib/clientChanges";
import type { VersionEntry } from "../../lib/schemas";
import { Badge } from "../../ui/primitives";
import { ChangeSections } from "./ChangeSections";
import { ClientChangeSections } from "./ClientChangeSections";

type Props = { entry: VersionEntry; base: string | null; latest: boolean; search: string };

const NO_CLIENT_CHANGES: ClientChanges = { settings: [], code: [] };

const DATE = new Intl.DateTimeFormat("en-GB", { year: "numeric", month: "long", day: "numeric" });

export function VersionBlock({ entry, base, latest, search }: Props) {
  const at = capturedAt(entry);
  return (
    <article className="border-b border-line py-8 last:border-b-0">
      <div className="flex flex-col gap-4 md:flex-row md:gap-8">
        <div className="shrink-0 md:w-40">
          <div className="top-6 space-y-1.5 md:sticky">
            <h2 className="text-xl font-bold text-white">{entry.version}</h2>
            {latest && <Badge tone="accent">Latest</Badge>}
            {at && <div className="text-[13px] text-subtle" title="When the data was pulled from the game">{DATE.format(new Date(at))}</div>}
            {entry.manifest.game?.unity_version && <div className="text-[11px] text-faint">Unity {entry.manifest.game.unity_version}</div>}
          </div>
        </div>
        <div className="min-w-0 flex-1 border-line md:border-l md:pl-8">
          {base ? (
            <Suspense fallback={<p className="text-sm text-subtle">Comparing with {base}…</p>}>
              <VersionNotes version={entry.version} base={base} search={search} />
            </Suspense>
          ) : (
            <p className="text-sm text-subtle">First snapshot, so there is no earlier version to compare with.{entry.manifest.note && ` ${entry.manifest.note}`}</p>
          )}
        </div>
      </div>
    </article>
  );
}

function VersionNotes({ version, base, search }: { version: string; base: string; search: string }) {
  // Started together so the three files load in parallel.
  const loading = [getData(base), getData(version), getVersionDiff(version, base)] as const;
  const before = use(loading[0]);
  const after = use(loading[1]);
  const diff = use(loading[2]);
  const changes = useMemo(() => versionChanges(before, after), [before, after]);
  const client = useMemo(() => (diff ? clientChanges(diff) : NO_CLIENT_CHANGES), [diff]);
  const shown = filterChanges(changes, search);
  const shownClient = filterClientChanges(client, search);
  if (!changes.types.length && !hasClientChanges(client)) return <p className="text-sm text-subtle">No changes since {base}.</p>;
  if (!shown.types.length && !hasClientChanges(shownClient)) return <p className="text-sm text-subtle">Nothing in this version matches the search.</p>;
  const { added, changed, removed } = shown.totals;
  return (
    <div className="space-y-6">
      {!changes.types.length && <p className="text-xs text-subtle">No data changes since {base}.</p>}
      {shown.types.length > 0 && (
        <>
          <p className="text-xs text-subtle">
            Data since {base}: <span className="text-emerald-300">{added} added</span> · <span className="text-accent">{changed} changed</span> · <span className="text-rose-300">{removed} removed</span>
          </p>
          <ChangeSections changes={shown} />
        </>
      )}
      <ClientChangeSections changes={shownClient} />
    </div>
  );
}
