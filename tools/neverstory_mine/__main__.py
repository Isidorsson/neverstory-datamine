"""Neverstory data-mining pipeline.

    python -m neverstory_mine [all|code|data|scenes|assets|diff] [--game DIR] [--snapshots DIR] [--from VERSION] [--to VERSION]

Each step writes into snapshots/<client version>/<step>/ and records itself in manifest.json.
`all` runs every step, then diffs the data, scene settings and code against the previous snapshot if there is one.
`diff --to VERSION` diffs an existing snapshot again without reading the installed game.
"""

import argparse
import time
from pathlib import Path

from .assets import export_assets
from .code import decompile_code, find_ilspycmd
from .definitions import dump_definitions
from .diff import write_diff
from .game import GameInstall, read_install
from .output import record_diff, record_step, snapshot_dir
from .planner_sources import changed_planner_sources, referenced_names
from .references import build_name_index
from .scenes import dump_scenes
from .schema import extract_schema
from .unity_env import load_environment

DATAMINE_ROOT = Path(__file__).resolve().parents[2]
SITE_LIB = DATAMINE_ROOT / "site" / "src" / "lib"
# Site code that copies client formulas.
CLIENT_MATH_DIRS = [SITE_LIB / "skills", SITE_LIB / "clientMath"]
STEPS = ("code", "schema", "data", "scenes", "assets")


def main() -> None:
    args = parse_args()
    if args.step == "diff" and args.to:
        run_diff(args.snapshots, args.to, args.base)
        return
    install = read_install(args.game)
    snapshot = snapshot_dir(args.snapshots, install)
    print(f"Neverstory {install.client_version} (Unity {install.unity_version}) -> {snapshot}")
    if args.step in ("all", *STEPS):
        for step in STEPS if args.step == "all" else (args.step,):
            started = time.perf_counter()
            summary = run_step(step, install, snapshot / step)
            record_step(snapshot, install, step, summary)
            print(f"  {step}: {summary_line(summary)} ({time.perf_counter() - started:.0f}s)")
    if args.step in ("all", "diff"):
        run_diff(args.snapshots, install.client_version, args.base)


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(prog="neverstory_mine", description=__doc__.splitlines()[0])
    parser.add_argument("step", nargs="?", default="all", choices=("all", *STEPS, "diff"))
    parser.add_argument("--game", type=Path, default=DATAMINE_ROOT.parent, help="game folder (has Neverstory_Data)")
    parser.add_argument("--snapshots", type=Path, default=DATAMINE_ROOT / "snapshots")
    parser.add_argument("--from", dest="base", help="snapshot version to diff against (default: the previous one)")
    parser.add_argument("--to", help="with diff: the snapshot version to diff (default: the installed one)")
    return parser.parse_args()


def run_diff(snapshots: Path, version: str, base: str | None) -> None:
    snapshot = snapshots / version
    if not snapshot.is_dir():
        raise SystemExit(f"No snapshot {version} in {snapshots}")
    base = base or previous_version(snapshots, version)
    if base is None:
        print(f"  diff {version}: no earlier snapshot to compare with")
        return
    summary = write_diff(snapshots / base, snapshot, snapshot / f"diff-from-{base}.json")
    record_diff(snapshot, f"diff-from-{base}", summary)
    print(f"  diff {version} vs {base}: {summary_line(summary)}")
    warn_planner_sources(snapshots / base / "code", snapshot / "code")


def warn_planner_sources(old_code: Path, new_code: Path) -> None:
    """The site's formulas are copied from these client files, so a change means checking them by hand."""
    if not (old_code.is_dir() and new_code.is_dir()):
        return
    changed = changed_planner_sources(old_code, new_code, referenced_names(*CLIENT_MATH_DIRS))
    if changed:
        places = " and ".join(d.relative_to(DATAMINE_ROOT).as_posix() for d in CLIENT_MATH_DIRS)
        print(f"  WARNING: the site copies math from {len(changed)} changed client file(s); check {places}:")
        for path in changed:
            print(f"    {path}")


def previous_version(snapshots: Path, current: str) -> str | None:
    older = [p.name for p in snapshots.iterdir() if p.is_dir() and version_key(p.name) < version_key(current)]
    return max(older, key=version_key, default=None)


def version_key(version: str) -> tuple[int, ...]:
    return tuple(int(part) for part in version.split(".") if part.isdigit())


def run_step(step: str, install: GameInstall, out_dir: Path) -> dict:
    if step == "code":
        return decompile_code(install, find_ilspycmd(DATAMINE_ROOT / ".tools"), out_dir)
    if step == "schema":
        return extract_schema(out_dir.parent / "code", out_dir.parent / "schema.json")
    if step == "data":
        env = load_environment(install, install.asset_files)
        return dump_definitions(env, build_name_index(env), out_dir)
    if step == "scenes":
        env = load_environment(install, install.asset_files + install.scene_files)
        return dump_scenes(env, install, build_name_index(env), out_dir)
    if step == "assets":
        return export_assets(load_environment(install, install.asset_files + install.scene_files), out_dir)
    raise ValueError(f"Unknown step {step}")


def summary_line(summary: dict) -> str:
    parts = []
    for key, value in summary.items():
        if isinstance(value, dict):
            value = sum(v for v in value.values() if isinstance(v, int)) if value else 0
        parts.append(f"{key}={value}")
    return ", ".join(parts)


if __name__ == "__main__":
    main()
