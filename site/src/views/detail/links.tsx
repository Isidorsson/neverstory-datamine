// "Referenced by" and "In scenes" sections, plus the shared entity link.
import { typeTitle } from "../../lib/catalog";
import { humanize } from "../../lib/format";
import type { Entity } from "../../lib/model";
import { roomOfScene } from "../../lib/rooms";
import { useApp } from "../../ui/context";
import { AssetImage, Badge, cx, rarityClass, Section } from "../../ui/primitives";
import { imageUrl } from "../../ui/values";

export function EntityLink({ entity, size = 20, className }: { entity: Entity; size?: number; className?: string }) {
  const { snapshot, href, entityRoute } = useApp();
  return (
    <a href={href(entityRoute(entity))} className={cx("inline-flex min-w-0 items-center gap-2 hover:underline", rarityClass(entity.record.rarity) || "text-sky-300", className)} title={entity.key}>
      <AssetImage src={entity.icon ? imageUrl(snapshot.assets.url, entity.icon) : null} alt="" size={size} />
      <span className="truncate">{entity.label}</span>
    </a>
  );
}

export function Backlinks({ entity }: { entity: Entity }) {
  const { snapshot } = useApp();
  const links = snapshot.backlinks.get(entity.key) ?? [];
  if (links.length === 0) return null;
  const byType = new Map<string, typeof links>();
  for (const link of links) byType.set(link.from.type, [...(byType.get(link.from.type) ?? []), link]);
  return (
    <Section title="Referenced by" count={links.length}>
      <div className="space-y-3">
        {[...byType.entries()].map(([type, group]) => (
          <div key={type}>
            <div className="mb-1 text-xs text-muted">{typeTitle(type)}</div>
            <ul className="space-y-1">
              {group.map((link, i) => (
                <li key={`${link.from.key}-${i}`} className="flex items-center gap-2 text-sm">
                  <EntityLink entity={link.from} />
                  <span className="ml-auto shrink-0 font-mono text-[10px] text-subtle" title={link.path}>{fieldLabel(link.path)}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </Section>
  );
}

export function Placements({ entity }: { entity: Entity }) {
  const { snapshot, href } = useApp();
  const placements = snapshot.placements.get(entity.key) ?? [];
  if (placements.length === 0) return null;
  const byScene = new Map<string, typeof placements>();
  const roomLabel = (name: string) => {
    const scene = snapshot.scenes.find((s) => s.scene === name);
    return scene && roomOfScene(snapshot, scene)?.label;
  };
  for (const p of placements) byScene.set(p.scene, [...(byScene.get(p.scene) ?? []), p]);
  return (
    <Section title="Placed in scenes" count={placements.length}>
      <ul className="space-y-1.5">
        {[...byScene.entries()].map(([scene, list]) => (
          <li key={scene} className="flex items-center gap-2 text-sm">
            <a href={href({ view: "scenes", scene })} className="text-sky-300 hover:underline">{scene.replace(/_/g, " ")}</a>
            {roomLabel(scene) && <span className="text-muted">{roomLabel(scene)}</span>}
            <Badge>{list.length}×</Badge>
            {list.some((p) => !p.active) && <Badge tone="bad" title="Some are disabled in the scene">inactive</Badge>}
            <span className="ml-auto truncate font-mono text-[10px] text-subtle">{list[0]?.component}</span>
          </li>
        ))}
      </ul>
    </Section>
  );
}

/** "entries[2].item" -> "Entries › Item". */
export function fieldLabel(path: string): string {
  return path
    .split(".")
    .map((part) => humanize(part.replace(/\[\d+\]/g, "")))
    .join(" › ");
}
