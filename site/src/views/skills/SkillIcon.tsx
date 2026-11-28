import type { Skill } from "../../lib/skills/data";
import { useApp } from "../../ui/context";
import { AssetImage } from "../../ui/primitives";
import { imageUrl } from "../../ui/values";

export function SkillIcon({ skill, size = 24, dim = false }: { skill: Skill; size?: number; dim?: boolean }) {
  const { snapshot } = useApp();
  return <AssetImage src={skill.entity.icon ? imageUrl(snapshot.assets.url, skill.entity.icon) : null} alt="" size={size} className={dim ? "grayscale" : undefined} />;
}
