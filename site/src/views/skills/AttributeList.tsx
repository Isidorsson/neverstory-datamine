// "Your attributes": Strength, Dexterity, Intelligence and Vitality with − / + to place the level's points by hand.
// Shift-click + puts every point left into one attribute.
import { ATTRIBUTES, attributeTotal, NO_ATTRIBUTES } from "../../lib/skills/attributes";
import type { Build } from "../../lib/skills/build";
import { attributePointsAt } from "../../lib/skills/points";
import { buttonClass, cx } from "../../ui/primitives";
import { RankStepper } from "./RankList";

export function AttributeList({ build, onChange }: { build: Build; onChange: (build: Build) => void }) {
  const earned = attributePointsAt(build.level);
  const spent = attributeTotal(build.attributes);
  const over = spent > earned;
  const left = Math.max(0, earned - spent);
  return (
    <div className="space-y-1">
      <div className="flex items-baseline justify-between text-[11px] text-muted" title={over ? `Level ${build.level} gives only ${earned} attribute points` : `${earned - spent} of ${earned} attribute points left`}>
        <span className={cx("font-mono", over ? "text-rose-300" : "text-muted")}>
          {spent}/{earned} points{over && " · too many"}
        </span>
        <button type="button" onClick={() => onChange({ ...build, attributes: NO_ATTRIBUTES })} className={buttonClass("ghost")} disabled={spent === 0}>
          Clear
        </button>
      </div>
      <ul>
        {ATTRIBUTES.map((a) => (
          <li key={a.id} className="flex items-center gap-2 py-0.5" title={`Each point: ${a.effect}`}>
            <span className="min-w-0 flex-1 truncate text-xs text-zinc-200">{a.label}</span>
            <RankStepper name={a.label} rank={build.attributes[a.id]} maxRank={build.attributes[a.id] + left} shown={String(build.attributes[a.id])} onChange={(n) => onChange({ ...build, attributes: { ...build.attributes, [a.id]: Math.max(0, n) } })} />
          </li>
        ))}
      </ul>
    </div>
  );
}
