"""Game data: every ScriptableObject from the game's own code (skills, items, enemies, ...)."""

import sys
from collections import defaultdict
from pathlib import Path

from .output import write_json
from .references import NameIndex, resolve_references
from .unity_env import read_script


def dump_definitions(env, names: NameIndex, out_dir: Path) -> dict:
    grouped, failures = collect_definitions(env, names)
    for class_name, items in grouped.items():
        items.sort(key=lambda item: str(item.get("m_Name", "")))
        write_json(out_dir / f"{class_name}.json", items)
    for class_name, error in failures.items():
        print(f"warning: could not read {class_name}: {error}", file=sys.stderr)
    return {
        "types": {name: len(items) for name, items in sorted(grouped.items())},
        "failed_types": failures,
    }


def collect_definitions(env, names: NameIndex) -> tuple[dict[str, list[dict]], dict[str, str]]:
    grouped: dict[str, list[dict]] = defaultdict(list)
    failures: dict[str, str] = {}
    for obj in env.objects:
        if obj.type.name != "MonoBehaviour" or obj.parse_monobehaviour_head().m_GameObject.path_id != 0:
            continue  # not a ScriptableObject: components belong to the scene dump
        script = read_script(obj)
        if script is None or not script.is_game_code:
            continue
        try:
            data = obj.parse_as_dict()
        except Exception as error:  # one bad layout should not stop the other types
            failures[script.class_name] = repr(error)
            continue
        item = resolve_references(data, obj.assets_file, names)
        item["_asset"] = f"{obj.assets_file.name}#{obj.path_id}"
        grouped[script.class_name].append(item)
    return grouped, failures
