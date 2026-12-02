"""Which client files the site copies its math from (skill planner, XP, enemy scaling, enchanting), and whether a patch changed them.

That TypeScript names its sources (`Projectile.cs`, `CombatMath.Offensive`, `PlayerStats`), so those
mentions are the list: a name counts when a decompiled .cs file of that name exists.
"""

import re
from pathlib import Path

# Foo.cs, Foo.member, or a CamelCase word with at least two humps (PlayerMana).
NAME_PATTERN = re.compile(r"\b([A-Z][A-Za-z0-9]*)(?=\.cs\b|\.[A-Za-z])|\b([A-Z][a-z0-9]+(?:[A-Z][a-z0-9]*)+)\b")


def referenced_names(*dirs: Path) -> set[str]:
    names = set()
    for path in (path for folder in dirs for path in folder.glob("*.ts")):
        if path.name.endswith(".test.ts"):
            continue
        for match in NAME_PATTERN.finditer(path.read_text(encoding="utf-8")):
            names.add(match.group(1) or match.group(2))
    return names


def changed_planner_sources(old_code: Path, new_code: Path, names: set[str]) -> list[str]:
    """Paths (relative to the code folder) of referenced files that differ, appeared or disappeared."""
    old_files = code_files(old_code, names)
    new_files = code_files(new_code, names)
    return sorted(
        relative
        for relative in old_files.keys() | new_files.keys()
        if relative not in old_files or relative not in new_files or old_files[relative].read_bytes() != new_files[relative].read_bytes()
    )


def code_files(code_dir: Path, names: set[str]) -> dict[str, Path]:
    return {path.relative_to(code_dir).as_posix(): path for path in code_dir.rglob("*.cs") if path.stem in names}
