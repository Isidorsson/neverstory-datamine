// The changelog: every version newest first, each with what changed in the game files since the one before.
import { useState } from "react";
import { useApp } from "../../ui/context";
import { Button, SearchInput } from "../../ui/primitives";
import { CompareView } from "./CompareView";
import { VersionBlock } from "./VersionBlock";

export function ChangelogView({ from, to }: { from: string | undefined; to: string | undefined }) {
  return from || to ? <CompareView from={from} to={to} /> : <Timeline />;
}

function Timeline() {
  const { versions, go } = useApp(); // newest first
  const [search, setSearch] = useState("");
  const [newest, previous] = versions;
  return (
    <div className="h-full min-h-0 overflow-y-auto">
      <div className="mx-auto max-w-5xl px-4 pt-10 md:px-6 pb-16">
        <header className="mb-8 text-center">
          <h1 className="text-3xl font-bold text-accent">Changelog</h1>
          <p className="mx-auto mt-2 max-w-xl text-muted">
            What changed in each version: the game's data, settings on scene objects, and which code files were worked on. It is read straight from the game files, so every change is listed, announced or not.
          </p>
          <div className="mx-auto mt-6 flex max-w-xl flex-wrap items-center gap-2">
            <div className="flex-1"><SearchInput value={search} onChange={setSearch} placeholder="Search by name, type or field" /></div>
            {newest && previous && (
              <Button onClick={() => go({ view: "changelog", from: previous.version, to: newest.version })} title="Every field that differs between two versions you pick">
                Compare two versions
              </Button>
            )}
          </div>
        </header>
        {versions.map((entry, i) => (
          <VersionBlock key={entry.version} entry={entry} base={versions[i + 1]?.version ?? null} latest={i === 0} search={search} />
        ))}
      </div>
    </div>
  );
}
