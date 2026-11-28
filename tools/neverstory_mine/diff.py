"""What changed in the game data between two snapshots (added, removed, changed fields)."""

import json
from pathlib import Path

from .output import write_json

IGNORED_KEYS = {"_asset"}  # path ids move between builds without meaning anything


def diff_snapshots(old_data: Path, new_data: Path) -> dict:
    report = {}
    for name in sorted({p.name for p in old_data.glob("*.json")} | {p.name for p in new_data.glob("*.json")}):
        changes = diff_records(load_records(old_data / name), load_records(new_data / name))
        if any(changes.values()):
            report[name.removesuffix(".json")] = changes
    return report


def write_diff(old_data: Path, new_data: Path, out_path: Path) -> dict:
    report = diff_snapshots(old_data, new_data)
    write_json(out_path, report)
    return {
        "types_changed": len(report),
        "added": sum(len(c["added"]) for c in report.values()),
        "removed": sum(len(c["removed"]) for c in report.values()),
        "changed": sum(len(c["changed"]) for c in report.values()),
    }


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
