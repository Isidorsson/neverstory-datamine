// One version in the changelog: its details pinned on the left, its changes since the version before on the right.
import { Suspense, use, useMemo } from "react";
import { getData } from "../../lib/api";
import { capturedAt, filterChanges, versionChanges } from "../../lib/changelog";
import type { VersionEntry } from "../../lib/schemas";
import { Badge } from "../../ui/primitives";
import { ChangeSections } from "./ChangeSections";

type Props = { entry: VersionEntry; base: string | null; latest: boolean; search: string };

const DATE = new Intl.DateTimeFormat("en-GB", { year: "numeric", month: "long", day: "numeric" });

export function VersionBlock({ entry, base, latest, search }: Props) {
  const at = capturedAt(entry);
  return (
    <article className="border-b border-line py-8 last:border-b-0">
      <div className="flex gap-8">
        <div className="w-40 shrink-0">
          <div className="sticky top-6 space-y-1.5">
            <h2 className="text-xl font-bold text-white">{entry.version}</h2>
            {latest && <Badge tone="accent">Latest</Badge>}
            {at && <div className="text-[13px] text-subtle" title="When the data was pulled from the game">{DATE.format(new Date(at))}</div>}
            {entry.manifest.game?.unity_version && <div className="text-[11px] text-faint">Unity {entry.manifest.game.unity_version}</div>}
          </div>
        </div>
        <div className="min-w-0 flex-1 border-l border-line pl-8">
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
  const before = use(getData(base));
  const after = use(getData(version));
  const changes = useMemo(() => versionChanges(before, after), [before, after]);
  const shown = filterChanges(changes, search);
  if (!changes.types.length) return <p className="text-sm text-subtle">No data changes since {base}.</p>;
  if (!shown.types.length) return <p className="text-sm text-subtle">Nothing in this version matches the search.</p>;
  const { added, changed, removed } = shown.totals;
  return (
    <div className="space-y-6">
      <p className="text-xs text-subtle">
        Since {base}: <span className="text-emerald-300">{added} added</span> · <span className="text-accent">{changed} changed</span> · <span className="text-rose-300">{removed} removed</span>
      </p>
      <ChangeSections changes={shown} />
    </div>
  );
}
