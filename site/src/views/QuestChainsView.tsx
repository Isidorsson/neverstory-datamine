// Every quest as a chain: what opens what, grouped by the journal's categories.
import { chainRun, chainSize, questChains, type QuestNode } from "../lib/quests";
import { useApp } from "../ui/context";
import { Badge, EmptyState } from "../ui/primitives";
import { EntityLink } from "./detail/links";
import { entityOf, num } from "./detail/shared";

export function QuestChainsView() {
  const { snapshot } = useApp();
  const chains = questChains(snapshot);
  if (!chains.length) return <EmptyState title="No quests in this snapshot" />;
  const groups = new Map<number, QuestNode[]>();
  for (const node of chains) {
    const category = num(node.quest.record.category);
    groups.set(category, [...(groups.get(category) ?? []), node]);
  }
  return (
    <div className="h-full overflow-y-auto px-5 py-4">
      <div className="mx-auto max-w-3xl space-y-6">
        <header>
          <h1 className="text-lg font-semibold text-white">Quest chains</h1>
          <p className="text-sm text-muted">Quests along one line open one after another, top to bottom. An indented branch opens after the quest above it.</p>
        </header>
        {[...groups].sort(([a], [b]) => a - b).map(([category, nodes]) => (
          <section key={category}>
            <h2 className="mb-2 flex items-baseline gap-2 text-sm font-semibold text-white">
              {snapshot.typeInfo.enumLabel("QuestCategory", category)}
              <span className="text-xs font-normal text-muted">{nodes.reduce((sum, n) => sum + chainSize(n), 0)}</span>
            </h2>
            <div className="rounded-lg border border-line bg-panel/50 px-4 py-2">
              <Chain nodes={nodes} />
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

/** Quests that follow one another share a line, so a long story doesn't drift off to the right; only branches indent. */
function Chain({ nodes }: { nodes: QuestNode[] }) {
  return (
    <ul className="space-y-2">
      {nodes.map((node) => {
        const run = chainRun(node);
        const branches = run.at(-1)?.next ?? [];
        return (
          <li key={node.quest.key} className={run.length > 1 || branches.length ? "border-l-2 border-accent/50 pl-3" : "border-l-2 border-transparent pl-3"}>
            {run.map((n) => <QuestLine key={n.quest.key} node={n} />)}
            {branches.length > 0 && <div className="mt-1 ml-3"><Chain nodes={branches} /></div>}
          </li>
        );
      })}
    </ul>
  );
}

function QuestLine({ node }: { node: QuestNode }) {
  const { snapshot } = useApp();
  const { quest, alsoNeeds } = node;
  const giver = entityOf(snapshot, quest.record.giver);
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 py-1 text-sm">
      <EntityLink entity={quest} />
      {num(quest.record.repeatable) > 0 && <Badge tone="good">repeatable</Badge>}
      {alsoNeeds.length > 0 && <span className="text-xs text-muted">also needs {alsoNeeds.map((q) => q.label).join(", ")}</span>}
      <span className="ml-auto flex items-center gap-2 text-xs text-muted">
        {giver && <EntityLink entity={giver} size={16} />}
        <span className="w-12 text-right font-mono">Lv {num(quest.record.requiredLevel)}+</span>
      </span>
    </div>
  );
}
