"""What changed between two snapshots: data records, scene component settings, and which code files moved."""

import difflib
import json
from pathlib import Path

from .output import write_json

IGNORED_KEYS = {"_asset"}  # path ids move between builds without meaning anything
SCENE_INDEX = "index.json"


def diff_snapshots(old: Path, new: Path) -> dict:
    return {
        "data": diff_data(old / "data", new / "data"),
        "settings": diff_settings(old / "scenes", new / "scenes"),
        "code": diff_code(old / "code", new / "code"),
    }


def write_diff(old: Path, new: Path, out_path: Path) -> dict:
    report = diff_snapshots(old, new)
    write_json(out_path, report)
    data = report["data"].values()
    return {
        "types_changed": len(report["data"]),
        "added": sum(len(c["added"]) for c in data),
        "removed": sum(len(c["removed"]) for c in data),
        "changed": sum(len(c["changed"]) for c in data),
        "settings_changed": len(report["settings"]),
        "code_files_changed": len(report["code"]),
    }


def diff_data(old_data: Path, new_data: Path) -> dict:
    report = {}
    for name in sorted({p.name for p in old_data.glob("*.json")} | {p.name for p in new_data.glob("*.json")}):
        changes = diff_records(load_records(old_data / name), load_records(new_data / name))
        if any(changes.values()):
            report[name.removesuffix(".json")] = changes
    return report


def diff_settings(old_scenes: Path, new_scenes: Path) -> list[dict]:
    """Component field changes on objects placed in both versions of a scene. Moves are left out."""
    changes = []
    for name in sorted(scene_names(old_scenes) & scene_names(new_scenes)):
        old_objects = placed_components(old_scenes / f"{name}.json")
        new_objects = placed_components(new_scenes / f"{name}.json")
        for path in sorted(old_objects.keys() & new_objects.keys()):
            fields = diff_values(old_objects[path], new_objects[path], "")
            if fields:
                changes.append({"scene": name, "object": path, "fields": fields})
    return changes


def diff_code(old_code: Path, new_code: Path) -> list[dict]:
    """Code files that differ, with line counts only: the code itself stays out of the report."""
    old_files = code_files(old_code)
    new_files = code_files(new_code)
    report = []
    for relative in sorted(old_files.keys() | new_files.keys()):
        old_lines = read_lines(old_files.get(relative))
        new_lines = read_lines(new_files.get(relative))
        if old_lines == new_lines:
            continue
        status = "added" if relative not in old_files else "removed" if relative not in new_files else "changed"
        added, removed = line_counts(old_lines, new_lines)
        report.append({"path": relative, "status": status, "added": added, "removed": removed})
    return report


def load_records(path: Path) -> dict[str, dict]:
    if not path.exists():
        return {}
    return {record_key(r, i): r for i, r in enumerate(json.loads(path.read_text(encoding="utf-8")))}


def record_key(record: dict, position: int) -> str:
    return str(record.get("m_Name") or record.get("id") or f"#{position}")


def diff_records(old: dict[str, dict], new: dict[str, dict]) -> dict:
    changed = {}
    for key in sorted(old.keys() & new.keys()):
        fields = diff_values(old[key], new[key], "")
        if fields:
            changed[key] = fields
    return {"added": sorted(new.keys() - old.keys()), "removed": sorted(old.keys() - new.keys()), "changed": changed}


def diff_values(old, new, path: str) -> dict[str, list]:
    if isinstance(old, dict) and isinstance(new, dict):
        result = {}
        for key in sorted(old.keys() | new.keys()):
            if key in IGNORED_KEYS:
                continue
            result.update(diff_values(old.get(key), new.get(key), f"{path}.{key}" if path else key))
        return result
    if isinstance(old, list) and isinstance(new, list) and len(old) == len(new):
        result = {}
        for i, (a, b) in enumerate(zip(old, new)):
            result.update(diff_values(a, b, f"{path}[{i}]"))
        return result
    return {} if old == new else {path: [old, new]}


def scene_names(scenes: Path) -> set[str]:
    return {p.stem for p in scenes.glob("*.json") if p.name != SCENE_INDEX}


def placed_components(scene_file: Path) -> dict[str, dict]:
    """Components by object path; a path that repeats gets ' #2', ' #3' in scene order."""
    objects = {}
    seen: dict[str, int] = {}
    for obj in json.loads(scene_file.read_text(encoding="utf-8"))["placed"]:
        seen[obj["path"]] = seen.get(obj["path"], 0) + 1
        key = obj["path"] if seen[obj["path"]] == 1 else f"{obj['path']} #{seen[obj['path']]}"
        objects[key] = obj["components"]
    return objects


def code_files(code_dir: Path) -> dict[str, Path]:
    return {path.relative_to(code_dir).as_posix(): path for path in code_dir.rglob("*.cs")}


def read_lines(path: Path | None) -> list[str]:
    return path.read_text(encoding="utf-8").splitlines() if path else []


def line_counts(old: list[str], new: list[str]) -> tuple[int, int]:
    added = removed = 0
    for tag, i1, i2, j1, j2 in difflib.SequenceMatcher(None, old, new, autojunk=False).get_opcodes():
        if tag in ("replace", "delete"):
            removed += i2 - i1
        if tag in ("replace", "insert"):
            added += j2 - j1
    return added, removed
