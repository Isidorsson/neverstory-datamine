// Which sections a type gets on its page, and the short ones: items, shops, dialogue, classes and NPCs.
import type { ComponentType } from "react";
import { formatNumber } from "../../lib/format";
import { indexIn, questUse } from "../../lib/backlinks";
import { isBossUnique } from "../../lib/loot/bossPick";
import type { Entity, Snapshot } from "../../lib/model";
import { sellPrice, shopPrice } from "../../lib/prices";
import { records as list } from "../../lib/records";
import { useApp } from "../../ui/context";
import { Badge, Section } from "../../ui/primitives";
import { RefChip } from "../../ui/values";
import { EntityLink } from "./links";
import { EnchantSection } from "./EnchantSection";
import { EnemySection } from "./EnemySection";
import { LootSection } from "./LootTable";
import { QuestSection } from "./QuestSection";
import { RoomSection } from "./RoomSection";
import { entityOf, num, Stat, type SectionProps } from "./shared";
import { SkillDamageSection } from "./SkillDamageSection";
import { dropChance, EquipmentLuckSection, LuckInput, LuckNote, useLuck } from "./luck";

/** What a merchant asks and pays. price 0 means no merchant sells it, and then no merchant buys it either. */
function PriceSection({ entity }: SectionProps) {
  const sells = sellPrice(entity.record);
  if (sells === null) return null;
  return (
    <Section title="Price">
      {sells > 0 ? (
        <div className="grid grid-cols-3 gap-2">
          <Stat label="price" value={entity.record.price} />
          <Stat label="sellsFor" value={sells} />
        </div>
      ) : (
        <p className="text-sm text-muted">No price, so merchants won't buy it.</p>
      )}
    </Section>
  );
}

function ItemSection({ entity }: SectionProps) {
  return (
    <>
      <PriceSection entity={entity} />
      <ItemSourcesSection entity={entity} />
      <ItemUsesSection entity={entity} />
    </>
  );
}

type ItemDrop = { enemy: Entity | null; table: Entity; entry: Record<string, unknown> | undefined };

/** The list row a backlink points at, e.g. the loot entry behind "entries[3].item". Each row gets its own link. */
function rowAt(record: Record<string, unknown>, field: string, path: string): Record<string, unknown> | undefined {
  const i = indexIn(path, field);
  return i === null ? undefined : list(record[field])[i];
}

/** Where an item comes from: enemy drops (with odds), shops, quest rewards. */
function ItemSourcesSection({ entity }: SectionProps) {
  const { snapshot } = useApp();
  const links = snapshot.backlinks.get(entity.key) ?? [];
  const drops = links.filter((l) => l.from.type === "LootTable").flatMap((l): ItemDrop[] => {
    const entry = rowAt(l.from.record, "entries", l.path);
    const enemies = (snapshot.backlinks.get(l.from.key) ?? []).filter((b) => b.from.type === "EnemyDefinition").map((b) => b.from);
    return enemies.length ? enemies.map((enemy) => ({ enemy, table: l.from, entry })) : [{ enemy: null, table: l.from, entry }];
  });
  const shops = links.filter((l) => l.from.type === "ShopDefinition").map((l) => ({
    shop: l.from,
    price: shopPrice(rowAt(l.from.record, "items", l.path) ?? {}, entity.record),
  }));
  const quests = links.filter((l) => l.from.type === "QuestDefinition" && questUse(l.path) !== "objective" && questUse(l.path) !== null);
  const { percent, luck, setPercent } = useLuck();
  if (!drops.length && !shops.length && !quests.length) return null;
  return (
    <Section title="How to get it" actions={drops.length > 0 && <LuckInput percent={percent} onChange={setPercent} />}>
      {drops.length > 0 && <div className="mb-2"><LuckNote luck={luck} /></div>}
      <ul className="space-y-1.5 text-sm">
        {drops.map(({ enemy, table, entry }, i) => {
          const cells = entry ? dropChance(table, entry, entity, luck) : null;
          return (
          <li key={`d${i}`} className="flex items-center gap-2">
            <Badge>drop</Badge>
            <EntityLink entity={enemy ?? table} />
            {entry?.questOnly !== null && entry?.questOnly !== undefined && <QuestOnlyBadge snapshot={snapshot} quest={entry.questOnly} />}
            {entry && isBossUnique(entry) && <Badge tone="accent">boss unique</Badge>}
            <span className="ml-auto font-mono text-xs">{cells?.chance}</span>
            <span className="w-24 text-right font-mono text-[11px] text-muted">{cells?.odds}</span>
          </li>
          );
        })}
        {shops.map(({ shop, price }) => (
          <li key={shop.key} className="flex items-center gap-2">
            <Badge tone="good">shop</Badge>
            <EntityLink entity={shop} />
            <span className="ml-auto font-mono text-xs text-zinc-100">{price > 0 ? `${formatNumber(price)}g` : ""}</span>
          </li>
        ))}
        {quests.map((q, i) => (
          <li key={`q${i}`} className="flex items-center gap-2">
            <Badge tone="info">{questUse(q.path)}</Badge>
            <EntityLink entity={q.from} />
          </li>
        ))}
      </ul>
    </Section>
  );
}

function QuestOnlyBadge({ snapshot, quest }: { snapshot: Snapshot; quest: unknown }) {
  const name = entityOf(snapshot, quest)?.label;
  return <Badge tone="info" title={name ? `Only drops while ${name} is active` : "Only drops while its quest is active"}>quest</Badge>;
}

/** Quests that ask for the item: how many, and whether turning in uses them up. */
function ItemUsesSection({ entity }: SectionProps) {
  const { snapshot } = useApp();
  const uses = (snapshot.backlinks.get(entity.key) ?? []).flatMap((l) => {
    if (l.from.type !== "QuestDefinition" || questUse(l.path) !== "objective") return [];
    const objective = rowAt(l.from.record, "objectives", l.path);
    return objective ? [{ quest: l.from, objective }] : [];
  });
  if (!uses.length) return null;
  return (
    <Section title="Used for" count={uses.length}>
      <ul className="space-y-1.5 text-sm">
        {uses.map(({ quest, objective }, i) => (
          <li key={i} className="flex items-center gap-2">
            <Badge tone="info">quest</Badge>
            <EntityLink entity={quest} />
            {num(objective.consumeOnTurnIn) > 0 && <span className="text-xs text-muted">used up on turn-in</span>}
            <span className="ml-auto font-mono text-xs text-zinc-100">×{formatNumber(num(objective.quantity))}</span>
          </li>
        ))}
      </ul>
    </Section>
  );
}

function EquipmentSection({ entity }: SectionProps) {
  return (
    <>
      <ItemSection entity={entity} />
      <EnchantSection entity={entity} />
      <EquipmentLuckSection entity={entity} />
    </>
  );
}

function ShopSection({ entity }: SectionProps) {
  const { snapshot } = useApp();
  return (
    <Section title="Stock" count={list(entity.record.items).length}>
      <ul className="space-y-1.5 text-sm">
        {list(entity.record.items).map((row, i) => {
          const item = entityOf(snapshot, row.item);
          return (
            <li key={i} className="flex items-center gap-2">
              {item ? <EntityLink entity={item} /> : <RefChip value={String(row.item)} />}
              <span className="ml-auto font-mono text-zinc-100">{formatNumber(shopPrice(row, item?.record))}g</span>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

function DialogueSection({ entity }: SectionProps) {
  const { snapshot } = useApp();
  const nodes = list(entity.record.nodes);
  const anchor = (id: unknown) => `node-${entity.key}-${String(id)}`;
  return (
    <Section title="Conversation" count={nodes.length}>
      <div className="space-y-2">
        {nodes.map((node) => (
          <div key={String(node.id)} id={anchor(node.id)} className="scroll-mt-4 rounded-md bg-surface/60 p-3 ring-1 ring-line ring-inset target:ring-accent">
            <div className="mb-1 flex items-center gap-2 font-mono text-[10px] text-muted">
              {String(node.id)}
              {num(node.playerLine) > 0 && <Badge tone="info">player</Badge>}
            </div>
            <p className="text-sm whitespace-pre-wrap text-zinc-200">{String(node.text ?? "")}</p>
            {list(node.choices).length > 0 && (
              <ul className="mt-2 space-y-1 border-t border-line pt-2 text-sm">
                {list(node.choices).map((choice, i) => (
                  <li key={i} className="flex items-center gap-2">
                    <span className="text-accent">›</span>
                    <span>{String(choice.text ?? "")}</span>
                    {num(choice.action) > 0 && <Badge>{snapshot.typeInfo.enumLabel("DialogueAction", num(choice.action))}</Badge>}
                    {choice.argument ? <span className="font-mono text-[10px] text-muted">{String(choice.argument)}</span> : null}
                    {choice.next ? <a href={`#${anchor(choice.next)}`} onClick={(e) => { e.preventDefault(); document.getElementById(anchor(choice.next))?.scrollIntoView({ behavior: "smooth", block: "nearest" }); }} className="ml-auto font-mono text-[11px] text-sky-300">→ {String(choice.next)}</a> : null}
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>
    </Section>
  );
}

function ClassSection({ entity }: SectionProps) {
  const { snapshot } = useApp();
  const skills = (snapshot.types.get("SkillDefinition") ?? []).filter((s) => entityOf(snapshot, s.record.requiredClass) === entity);
  if (!skills.length) return null;
  return (
    <Section title="Skills" count={skills.length}>
      <ul className="space-y-1.5 text-sm">
        {skills.map((skill) => (
          <li key={skill.key} className="flex items-center gap-2">
            <EntityLink entity={skill} />
            <Badge>{snapshot.typeInfo.enumLabel("SkillEffect", num(skill.record.effect))}</Badge>
            <span className="ml-auto font-mono text-xs text-muted">Lv {formatNumber(num(skill.record.requiredLevel))}</span>
          </li>
        ))}
      </ul>
    </Section>
  );
}

function NpcSection({ entity }: SectionProps) {
  const { snapshot } = useApp();
  const quests = (snapshot.backlinks.get(entity.key) ?? []).filter((b) => b.from.type === "QuestDefinition" && b.path === "giver");
  if (!quests.length) return null;
  return (
    <Section title="Gives quests" count={quests.length}>
      <div className="flex flex-col gap-1.5 text-sm">{quests.map((q) => <EntityLink key={q.from.key} entity={q.from} />)}</div>
    </Section>
  );
}

export const SPECIAL_SECTIONS: Record<string, ComponentType<SectionProps>> = {
  LootTable: LootSection,
  EnemyDefinition: EnemySection,
  EquipmentDefinition: EquipmentSection,
  ItemDefinition: ItemSection,
  ConsumableDefinition: ItemSection,
  PetDefinition: ItemSection,
  ShopDefinition: ShopSection,
  QuestDefinition: QuestSection,
  DialogueDefinition: DialogueSection,
  ClassDefinition: ClassSection,
  RoomDefinition: RoomSection,
  NpcDefinition: NpcSection,
  SkillDefinition: SkillDamageSection,
};
