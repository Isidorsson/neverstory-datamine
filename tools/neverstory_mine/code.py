"""Game code: decompile DesertRPG.Runtime.dll to a browsable C# project with ilspycmd."""

import subprocess
from pathlib import Path

from .game import GameInstall
from .unity_env import GAME_ASSEMBLY


def find_ilspycmd(tools_dir: Path) -> Path:
    matches = sorted(tools_dir.glob(".store/ilspycmd/*/ilspycmd.win-x64/*/tools/any/win-x64/ilspycmd.exe"))
    if not matches:
        raise FileNotFoundError(f"ilspycmd not found under {tools_dir}; run tools/setup.ps1 first")
    return matches[-1]


def decompile_code(install: GameInstall, ilspycmd: Path, out_dir: Path) -> dict:
    dll = install.managed_dir / f"{GAME_ASSEMBLY}.dll"
    target = out_dir / GAME_ASSEMBLY
    target.mkdir(parents=True, exist_ok=True)
    command = [str(ilspycmd), "-p", "-o", str(target), "-r", str(install.managed_dir), str(dll)]
    result = subprocess.run(command, capture_output=True, text=True)
    if result.returncode != 0:
        raise RuntimeError(f"ilspycmd failed ({result.returncode}): {result.stderr.strip()[-2000:]}")
    return {"assembly": dll.name, "files": sum(1 for _ in target.rglob("*.cs"))}
