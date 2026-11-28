"""Facts about the installed game: where its files are and which build it is."""

import json
from dataclasses import dataclass
from pathlib import Path

import UnityPy


@dataclass(frozen=True)
class GameInstall:
    root: Path
    data_dir: Path
    client_version: str
    unity_version: str
    build_guid: str
    scene_paths: tuple[str, ...]

    @property
    def managed_dir(self) -> Path:
        return self.data_dir / "Managed"

    @property
    def asset_files(self) -> list[Path]:
        return sorted(p for p in self.data_dir.iterdir() if p.suffix == ".assets")

    @property
    def scene_files(self) -> list[Path]:
        return [self.data_dir / f"level{i}" for i in range(len(self.scene_paths))]

    def scene_name(self, level_index: int) -> str:
        return Path(self.scene_paths[level_index]).stem


def read_install(root: Path) -> GameInstall:
    data_dir = next(root.glob("*_Data"), None)
    if data_dir is None:
        raise FileNotFoundError(f"No *_Data folder in {root}; is this the game folder?")
    ggm = data_dir / "globalgamemanagers"
    with open(ggm, "rb") as f:
        header = f.read(64)
    return GameInstall(
        root=root,
        data_dir=data_dir,
        client_version=json.loads((root / "client-version.json").read_text())["version"],
        unity_version=parse_unity_version(header),
        build_guid=parse_boot_config((data_dir / "boot.config").read_text()).get("build-guid", ""),
        scene_paths=read_scene_paths(ggm),
    )


def parse_unity_version(header: bytes) -> str:
    for chunk in header.split(b"\0"):
        text = chunk.decode("ascii", "ignore")
        if text[:1].isdigit() and text.count(".") >= 2:
            return text
    raise ValueError("No Unity version string in the globalgamemanagers header")


def parse_boot_config(text: str) -> dict[str, str]:
    pairs = (line.split("=", 1) for line in text.splitlines() if "=" in line)
    return {key.strip(): value.strip() for key, value in pairs}


def read_scene_paths(globalgamemanagers: Path) -> tuple[str, ...]:
    env = UnityPy.load(str(globalgamemanagers))
    for obj in env.objects:
        if obj.type.name == "BuildSettings":
            return tuple(obj.parse_as_dict()["scenes"])
    raise ValueError(f"No BuildSettings in {globalgamemanagers}")
