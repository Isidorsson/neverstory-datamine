// An entry in the changelog: its link when it still exists in the version being browsed, otherwise its name as text.
import { useApp } from "../../ui/context";
import { EntityLink } from "../detail/links";

export function Name({ entryKey, labels }: { entryKey: string; labels: Map<string, string> }) {
  const { snapshot } = useApp();
  const entity = snapshot.byKey.get(entryKey);
  return entity ? <EntityLink entity={entity} size={16} /> : <span className="text-zinc-200" title={entryKey}>{labels.get(entryKey) ?? entryKey}</span>;
}
