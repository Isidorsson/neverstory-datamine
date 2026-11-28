// Ctrl+K: jump to any entity, scene, media file or page.
import { useState } from "react";
import { searchEverything } from "../lib/palette";
import { useApp } from "../ui/context";
import { AssetImage, cx, Kbd } from "../ui/primitives";
import { imageUrl } from "../ui/values";

export function CommandPalette({ onClose }: { onClose: () => void }) {
  const { snapshot, go } = useApp();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const results = searchEverything(snapshot, query);
  const choose = (index: number) => {
    const result = results[index];
    if (!result) return;
    go(result.route);
    onClose();
  };
  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === "ArrowDown") setActive((i) => Math.min(results.length - 1, i + 1));
    else if (event.key === "ArrowUp") setActive((i) => Math.max(0, i - 1));
    else if (event.key === "Enter") choose(active);
    else return;
    event.preventDefault();
  };
  return (
    <dialog
      ref={(el) => {
        if (el && !el.open) el.showModal();
      }}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      className="mx-auto mt-[12vh] w-[min(40rem,92vw)] overflow-hidden rounded-xl border border-line bg-panel p-0 text-zinc-200 shadow-2xl backdrop:bg-black/60"
    >
      <input
        autoFocus
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setActive(0);
        }}
        onKeyDown={onKeyDown}
        placeholder="Search items, enemies, quests, NPCs, scenes, sprites…"
        spellCheck={false}
        className="h-12 w-full border-b border-line bg-transparent px-4 text-base text-white placeholder:text-muted focus:outline-none"
      />
      <ul className="max-h-[55vh] overflow-y-auto p-1.5">
        {results.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted">No matches</li>}
        {results.map((result, index) => (
          <li key={result.id}>
            <button
              type="button"
              onMouseMove={() => setActive(index)}
              onClick={() => choose(index)}
              ref={(el) => {
                if (el && index === active) el.scrollIntoView({ block: "nearest" });
              }}
              className={cx("flex w-full items-center gap-3 rounded-md px-3 py-1.5 text-left", index === active && "bg-accent/15")}
            >
              <AssetImage src={result.icon ? imageUrl(snapshot.assets.url, result.icon) : null} alt="" size={24} />
              <span className={cx("flex-1 truncate text-sm", index === active ? "text-white" : "text-zinc-200")}>{result.title}</span>
              <span className="text-xs text-muted">{result.subtitle}</span>
            </button>
          </li>
        ))}
      </ul>
      <footer className="flex gap-4 border-t border-line px-4 py-2 text-[11px] text-muted">
        <span><Kbd>↑</Kbd> <Kbd>↓</Kbd> move</span>
        <span><Kbd>Enter</Kbd> open</span>
        <span><Kbd>Esc</Kbd> close</span>
      </footer>
    </dialog>
  );
}
