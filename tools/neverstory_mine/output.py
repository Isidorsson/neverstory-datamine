"""Where snapshots go and how files are written."""

import json
import re
from datetime import datetime, timezone
from pathlib import Path

from .game import GameInstall

MANIFEST = "manifest.json"
UNSAFE_FILENAME_CHARS = re.compile(r'[<>:"/\\|?*\x00-\x1f]')


def snapshot_dir(snapshots_root: Path, install: GameInstall) -> Path:
    return snapshots_root / install.client_version


def write_json(path: Path, data) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, indent=2, ensure_ascii=False), encoding="utf-8")


def record_step(snapshot: Path, install: GameInstall, step: str, summary: dict) -> None:
    """Merge one step's summary into the snapshot manifest, keeping the other steps."""
    game = {"client_version": install.client_version, "unity_version": install.unity_version, "build_guid": install.build_guid}
    merge_into_manifest(snapshot, step, summary, game)


def record_diff(snapshot: Path, step: str, summary: dict) -> None:
    """Like record_step, but leaves the snapshot's game details alone, so older snapshots can be diffed again."""
    merge_into_manifest(snapshot, step, summary, None)


def merge_into_manifest(snapshot: Path, step: str, summary: dict, game: dict | None) -> None:
    path = snapshot / MANIFEST
    manifest = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
    if game is not None:
        manifest["game"] = game
    manifest.setdefault("steps", {})[step] = {
        "finished_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        **summary,
    }
    write_json(path, manifest)


def safe_filename(name: str, fallback: str) -> str:
    cleaned = UNSAFE_FILENAME_CHARS.sub("_", name).strip(" .")
    return cleaned or fallback


class UniqueNames:
    """Hands out file names that don't collide, adding the path id on a repeat."""

    def __init__(self):
        self.taken: set[str] = set()

    def claim(self, name: str, path_id: int, suffix: str) -> str:
        candidate = f"{name}{suffix}"
        if candidate.lower() in self.taken:
            candidate = f"{name}_{path_id}{suffix}"
        self.taken.add(candidate.lower())
        return candidate
