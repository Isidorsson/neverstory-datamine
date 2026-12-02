// A quest's page: what to do, what you get, and the quests before and after it.
import { formatNumber, humanize } from "../../lib/format";
import type { Entity } from "../../lib/model";
import { questRequires, questUnlocks } from "../../lib/quests";
import { records as list } from "../../lib/records";
import { useApp } from "../../ui/context";
import { Badge, Section } from "../../ui/primitives";
import { RefChip } from "../../ui/values";
import { EntityLink } from "./links";
import { entityOf, num, type SectionProps } from "./shared";

const DIALOGUE_FIELDS = ["offerText", "progressText", "completionText"] as const;

export function QuestSection({ entity }: SectionProps) {
  const { snapshot } = useApp();
  const r = entity.record;
  const giver = entityOf(snapshot, r.giver);
  const turnIn = entityOf(snapshot, r.turnIn);
  return (
    <>
      <Section title="Quest">
        <div className="mb-3 flex flex-wrap gap-2 text-sm">
          {giver && <span>From <EntityLink entity={giver} /></span>}
          {turnIn && <span>Turn in to <EntityLink entity={turnIn} /></span>}
          <Badge>Lv {formatNumber(num(r.requiredLevel))}+</Badge>
          {num(r.contentLevel) > num(r.requiredLevel) && <Badge title="The level the quest is made for">made for Lv {formatNumber(num(r.contentLevel))}</Badge>}
          <Badge>{snapshot.typeInfo.enumLabel("QuestCategory", num(r.category))}</Badge>
          <Badge>{humanize(snapshot.typeInfo.enumLabel("QuestSize", num(r.size)))}</Badge>
          {num(r.repeatable) > 0 && <Badge tone="good">repeatable</Badge>}
          {num(r.noXp) > 0 && <Badge>no XP</Badge>}
        </div>
        <ol className="space-y-1.5 text-sm">
          {list(r.objectives).map((objective, i) => {
            const target = entityOf(snapshot, objective.enemy) ?? entityOf(snapshot, objective.item) ?? entityOf(snapshot, objective.npc);
            return (
              <li key={i} className="flex items-center gap-2">
                <Badge tone="info">{snapshot.typeInfo.enumLabel("ObjectiveKind", num(objective.kind))}</Badge>
                <span className="text-zinc-200">{String(objective.description ?? "")}</span>
                {target && <EntityLink entity={target} />}
                <span className="ml-auto font-mono text-xs text-muted">×{num(objective.quantity)}</span>
              </li>
            );
          })}
        </ol>
        <QuestItems title="On accepting" rows={list(r.startItems)} />
        <QuestItems title="Rewards" rows={list(r.rewards)} />
      </Section>
      <QuestLinks quest={entity} />
      <QuestDialogue record={r} />
    </>
  );
}

function QuestItems({ title, rows }: { title: string; rows: Record<string, unknown>[] }) {
  const { snapshot } = useApp();
  if (!rows.length) return null;
  return (
    <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
      <span className="text-xs text-muted">{title}</span>
      {rows.map((row, i) => {
        const item = entityOf(snapshot, row.item);
        return (
          <span key={i} className="inline-flex items-center gap-1">
            {item ? <EntityLink entity={item} /> : <RefChip value={String(row.item)} />}
            {num(row.quantity) > 1 && <span className="text-muted">×{num(row.quantity)}</span>}
          </span>
        );
      })}
    </div>
  );
}

function QuestLinks({ quest }: { quest: Entity }) {
  const { snapshot, href } = useApp();
  const requires = questRequires(snapshot, quest);
  const unlocks = questUnlocks(snapshot, quest);
  if (!requires.length && !unlocks.length) return null;
  return (
    <Section title="Quest chain" actions={<a href={href({ view: "quests" })} className="text-xs text-sky-300 hover:underline">All chains</a>}>
      <div className="space-y-2 text-sm">
        <QuestList title="Requires" quests={requires} />
        <QuestList title="Unlocks" quests={unlocks} />
      </div>
    </Section>
  );
}

function QuestList({ title, quests }: { title: string; quests: Entity[] }) {
  if (!quests.length) return null;
  return (
    <div className="flex gap-3">
      <span className="w-16 shrink-0 text-xs leading-5 text-muted">{title}</span>
      <ul className="min-w-0 flex-1 space-y-1">
        {quests.map((quest) => (
          <li key={quest.key} className="flex items-center gap-2">
            <EntityLink entity={quest} />
            <span className="ml-auto shrink-0 font-mono text-xs text-muted">Lv {formatNumber(num(quest.record.requiredLevel))}+</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function QuestDialogue({ record }: { record: Record<string, unknown> }) {
  const texts = DIALOGUE_FIELDS.flatMap((field) => (typeof record[field] === "string" && record[field] ? [{ field, text: record[field] }] : []));
  if (!texts.length) return null;
  return (
    <Section title="Dialogue">
      <div className="space-y-2">
        {texts.map(({ field, text }) => (
          <blockquote key={field} className="rounded-md border-l-2 border-accent/50 bg-surface/60 px-3 py-2 text-sm whitespace-pre-wrap text-zinc-300">
            <div className="mb-1 text-[10px] tracking-wide text-muted uppercase">{field.replace("Text", "")}</div>
            {text}
          </blockquote>
        ))}
      </div>
    </Section>
  );
}
