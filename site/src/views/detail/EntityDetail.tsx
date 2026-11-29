// The right-hand panel for one entity: header, type-specific sections, links, all fields, raw JSON.
import { useState } from "react";
import { ignoredFields, typeTitle } from "../../lib/catalog";
import type { Entity } from "../../lib/model";
import { useApp } from "../../ui/context";
import { isBoolean, usePersistentState } from "../../ui/hooks";
import { AssetImage, Badge, Button, cx, rarityClass, Section } from "../../ui/primitives";
import { FieldList, imageUrl } from "../../ui/values";
import { Backlinks, Placements } from "./links";
import { SPECIAL_SECTIONS } from "./sections";

const SHOWN_ELSEWHERE = new Set(["m_Name", "displayName", "description"]);

export function EntityDetail({ entity }: { entity: Entity }) {
  const { snapshot, href, entityRoute } = useApp();
  const [hideEmpty, setHideEmpty] = usePersistentState("hideEmpty", true, isBoolean);
  const Special = SPECIAL_SECTIONS[entity.type];
  const icon = entity.icon ? imageUrl(snapshot.assets.url, entity.icon) : null;
  const description = typeof entity.record.description === "string" ? entity.record.description : "";
  const omit = new Set([...SHOWN_ELSEWHERE, ...ignoredFields(entity.type, entity.record)]);
  return (
    <article>
      <header className="flex gap-4 px-5 pt-5 pb-4">
        {icon && <AssetImage src={icon} alt={entity.label} size={64} className="checkerboard rounded-lg ring-1 ring-line" />}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <a href={href({ view: "type", type: entity.type })}>
              <Badge>{typeTitle(entity.type)}</Badge>
            </a>
            <span className="truncate font-mono text-[11px] text-muted" title="Asset name">{entity.key}</span>
          </div>
          <h2 className={cx("mt-1 text-xl font-semibold", rarityClass(entity.record.rarity) || "text-white")}>{entity.label}</h2>
          {description && <p className="mt-1.5 text-sm leading-relaxed text-zinc-300">{description}</p>}
          <div className="mt-3 flex gap-1.5">
            <CopyButton label="Copy link" text={() => `${location.origin}${location.pathname}${href(entityRoute(entity))}`} />
            <CopyButton label="Copy JSON" text={() => JSON.stringify(entity.record, null, 2)} />
          </div>
        </div>
      </header>
      {Special && <Special entity={entity} />}
      <Placements entity={entity} />
      <Backlinks entity={entity} />
      <Section
        title="All fields"
        actions={
          <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-muted">
            <input type="checkbox" checked={hideEmpty} onChange={(e) => setHideEmpty(e.target.checked)} className="accent-accent" />
            Hide empty and zero
          </label>
        }
      >
        <FieldList record={entity.record} owner={{ className: entity.type, path: "" }} hideEmpty={hideEmpty} omit={omit} />
      </Section>
      <Section title="Raw JSON">
        <details>
          <summary className="cursor-pointer text-xs text-muted hover:text-white">Show {String(entity.record._asset ?? "")}</summary>
          <pre className="mt-2 max-h-96 overflow-auto rounded-md bg-surface p-3 font-mono text-[11px] leading-relaxed text-zinc-300">{JSON.stringify(entity.record, null, 2)}</pre>
        </details>
      </Section>
    </article>
  );
}

function CopyButton({ label, text }: { label: string; text: () => string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text());
      setCopied(true);
      setTimeout(() => setCopied(false), 1200);
    } catch (error) {
      console.error("Clipboard write failed", error);
    }
  };
  return <Button onClick={() => void copy()}>{copied ? "Copied" : label}</Button>;
}
