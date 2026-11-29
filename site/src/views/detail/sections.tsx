// Type-specific detail sections: loot odds, item sources, spawns, quests, dialogue, shops, class skills.
import type { ComponentType } from "react";
import { formatNumber, formatPercent } from "../../lib/format";
import { indexIn, questUse } from "../../lib/backlinks";
import { bossUniqueShare, isBossUnique } from "../../lib/loot/bossPick";
import type { Entity, Snapshot } from "../../lib/model";
import { sellPrice, shopPrice } from "../../lib/prices";
import { records as list } from "../../lib/records";
import { parseRef } from "../../lib/refs";
import { useApp } from "../../ui/context";
import { Badge, Section } from "../../ui/primitives";
import { RefChip } from "../../ui/values";
import { EntityLink } from "./links";
import { SkillDamageSection } from "./SkillDamageSection";
import { dropChance, EquipmentLuckSection, LuckInput, LuckNote, OnePickNote, useLuck } from "./luck";

type SectionProps = { entity: Entity };

function entityOf(snapshot: Snapshot, value: unknown): Entity | undefined {
  const ref = parseRef(value);
  return ref?.kind === "MonoBehaviour" ? snapshot.byKey.get(ref.name) : undefined;
}

const num = (value: unknown) => (typeof value === "number" ? value : 0);

function LootTableView({ table }: { table: Entity }) {
  const { snapshot } = useApp();
  const record = table.record;
  const share = bossUniqueShare(record, list(record.entries));
  const shown = (e: Record<string, unknown>) => (share !== null && isBossUnique(e) ? share : num(e.chance));
  const entries = list(record.entries).sort((a, b) => shown(b) - shown(a));
  const { percent, luck, setPercent } = useLuck();
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-3">
        {num(record.goldChance) > 0 && (
          <p className="text-sm">
            <span className="text-zinc-100">Gold</span> {formatNumber(num(record.goldMin))} to {formatNumber(num(record.goldMax))},{" "}
            {formatPercent(num(record.goldChance))} of kills
          </p>
        )}
        <span className="ml-auto">
          <LuckInput percent={percent} onChange={setPercent} />
        </span>
      </div>
      <LuckNote luck={luck} />
      <OnePickNote table={table} />
      <table className="w-full text-sm">
        <thead className="text-left text-xs text-muted">
          <tr>
            <th className="py-1 font-medium">Item</th>
            <th className="py-1 text-right font-medium">Qty</th>
            <th className="py-1 text-right font-medium">{luck > 0 ? "Chance → luck ≈" : "Chance"}</th>
            <th className="py-1 text-right font-medium">Odds</th>
          </tr>
        </thead>
        <tbody>
          {entries.map((entry, i) => {
            const item = entityOf(snapshot, entry.item);
            const { chance, odds } = dropChance(table, entry, item, luck);
            const qty = num(entry.min) === num(entry.max) ? formatNumber(num(entry.min)) : `${num(entry.min)}–${num(entry.max)}`;
            return (
              <tr key={i} className="border-t border-line/50">
                <td className="py-1">
                  <span className="flex items-center gap-1.5">
                    {item ? <EntityLink entity={item} /> : <RefChip value={String(entry.item)} />}
                    {entry.questOnly !== null && entry.questOnly !== undefined && <Badge tone="info" title="Only drops while this quest is active">quest</Badge>}
                    {isBossUnique(entry) && <Badge tone="accent">boss unique</Badge>}
                  </span>
                </td>
                <td className="py-1 text-right font-mono">{qty}</td>
                <td className="py-1 text-right font-mono">{chance}</td>
                <td className="py-1 pl-2 text-right font-mono text-xs whitespace-nowrap text-muted">{odds}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function LootSection({ entity }: SectionProps) {
  const { snapshot } = useApp();
  const droppers = (snapshot.backlinks.get(entity.key) ?? []).filter((b) => b.from.type === "EnemyDefinition");
  return (
    <>
      <Section title="Drops" count={list(entity.record.entries).length}>
        <LootTableView table={entity} />
      </Section>
      {droppers.length > 0 && (
        <Section title="Used by">
          <div className="flex flex-wrap gap-3">{droppers.map((d) => <EntityLink key={d.from.key} entity={d.from} />)}</div>
        </Section>
      )}
    </>
  );
}

function EnemySection({ entity }: SectionProps) {
  const { snapshot } = useApp();
  const table = entityOf(snapshot, entity.record.lootTable);
  const pets = (snapshot.types.get("PetDefinition") ?? []).filter((p) => p.record.monsterId === entity.record.id);
  return (
    <>
      <Section title="Stats">
        <div className="grid grid-cols-3 gap-2">
          {(["level", "maxHealth", "attackDamage", "defense", "critChance", "xpMultiplier", "moveSpeed", "aggroRange", "respawnTime"] as const).map((field) => (
            <Stat key={field} label={field} value={entity.record[field]} />
          ))}
        </div>
      </Section>
      {table && (
        <Section title={`Loot · ${table.label}`}>
          <LootTableView table={table} />
        </Section>
      )}
      {pets.length > 0 && (
        <Section title="Pet">
          {pets.map((p) => <EntityLink key={p.key} entity={p} />)}
        </Section>
      )}
    </>
  );
}

function Stat({ label, value }: { label: string; value: unknown }) {
  const display = typeof value === "number" ? (label.endsWith("Chance") ? formatPercent(value) : formatNumber(value)) : "—";
  return (
    <div className="rounded-md bg-surface/70 px-2.5 py-1.5 ring-1 ring-line ring-inset">
      <div className="text-[10px] tracking-wide text-muted uppercase">{label.replace(/([A-Z])/g, " $1")}</div>
      <div className="font-mono text-sm text-zinc-100">{display}</div>
    </div>
  );
}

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

function QuestSection({ entity }: SectionProps) {
  const { snapshot } = useApp();
  const r = entity.record;
  return (
    <>
      <Section title="Quest">
        <div className="mb-3 flex flex-wrap gap-2 text-sm">
          {entityOf(snapshot, r.giver) && <span>From <EntityLink entity={entityOf(snapshot, r.giver) as Entity} /></span>}
          {entityOf(snapshot, r.turnIn) && <span>Turn in to <EntityLink entity={entityOf(snapshot, r.turnIn) as Entity} /></span>}
          <Badge>Lv {formatNumber(num(r.requiredLevel))}+</Badge>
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
        {list(r.rewards).length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
            <span className="text-xs text-muted">Rewards</span>
            {list(r.rewards).map((reward, i) => {
              const item = entityOf(snapshot, reward.item);
              return <span key={i} className="inline-flex items-center gap-1">{item ? <EntityLink entity={item} /> : <RefChip value={String(reward.item)} />}{num(reward.quantity) > 1 && <span className="text-muted">×{num(reward.quantity)}</span>}</span>;
            })}
          </div>
        )}
      </Section>
      <Section title="Dialogue">
        <div className="space-y-2">
          {(["offerText", "progressText", "completionText"] as const).map((field) =>
            typeof r[field] === "string" && r[field] ? (
              <blockquote key={field} className="rounded-md border-l-2 border-accent/50 bg-surface/60 px-3 py-2 text-sm whitespace-pre-wrap text-zinc-300">
                <div className="mb-1 text-[10px] tracking-wide text-muted uppercase">{field.replace("Text", "")}</div>
                {r[field] as string}
              </blockquote>
            ) : null,
          )}
        </div>
      </Section>
    </>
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

function RoomSection({ entity }: SectionProps) {
  const { snapshot, href } = useApp();
  const scene = snapshot.scenes.find((s) => s.unity_path === entity.record.scenePath);
  if (!scene) return null;
  return (
    <Section title="Scene">
      <a href={href({ view: "scenes", scene: scene.scene })} className="text-sm text-sky-300 hover:underline">
        Open {scene.scene.replace(/_/g, " ")} ({scene.placed.length} placed objects)
      </a>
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
