"""Media export: textures, sprites, meshes, audio, fonts and text assets as ordinary files."""

import sys
from collections import defaultdict
from dataclasses import dataclass
from pathlib import Path
from typing import Callable

from PIL import Image

from .output import UniqueNames, safe_filename, write_json


@dataclass(frozen=True)
class Exporter:
    folder: str
    write: Callable[[object, Path], list[Path]]  # (parsed asset, path without suffix) -> files written


def write_image(asset, base: Path) -> list[Path]:
    if not getattr(asset, "m_Width", 1) or not getattr(asset, "m_Height", 1):
        return []
    path = base.with_suffix(".png")
    if getattr(asset, "m_TextureFormat", None) == TEXTURE_FORMAT_RG16:
        image = rg16_image(asset.get_image_data(), asset.m_Width, asset.m_Height)
    else:
        image = asset.image
    image.save(path)
    return [path]


TEXTURE_FORMAT_RG16 = 62  # UnityPy 1.25.4 raises KeyError('raw') decoding this format


def rg16_image(data: bytes, width: int, height: int) -> Image.Image:
    """Two 8-bit channels per pixel, rows bottom-up: becomes an RGB image with blue = 0."""
    pixels = width * height
    red = Image.frombytes("L", (width, height), bytes(data[0 : pixels * 2 : 2]))
    green = Image.frombytes("L", (width, height), bytes(data[1 : pixels * 2 : 2]))
    blue = Image.new("L", (width, height), 0)
    return Image.merge("RGB", (red, green, blue)).transpose(Image.Transpose.FLIP_TOP_BOTTOM)


def write_mesh(asset, base: Path) -> list[Path]:
    obj_text = asset.export()
    if not obj_text:
        return []
    path = base.with_suffix(".obj")
    path.write_text(obj_text, encoding="utf-8")
    return [path]


def write_audio(asset, base: Path) -> list[Path]:
    written = []
    for index, (name, wav) in enumerate(asset.samples.items()):
        path = base.with_name(f"{base.name}_{index}.wav" if index else f"{base.name}.wav")
        path.write_bytes(wav)
        written.append(path)
    return written


def write_text(asset, base: Path) -> list[Path]:
    raw = asset.m_Script
    data = raw.encode("utf-8", "surrogateescape") if isinstance(raw, str) else bytes(raw)
    suffix = ".json" if data.lstrip()[:1] in (b"{", b"[") else ".txt"
    path = base.with_suffix(suffix)
    path.write_bytes(data)
    return [path]


def write_font(asset, base: Path) -> list[Path]:
    data = bytes(asset.m_FontData or b"")
    if not data:
        return []
    path = base.with_suffix(".otf" if data[:4] == b"OTTO" else ".ttf")
    path.write_bytes(data)
    return [path]


EXPORTERS = {
    "Texture2D": Exporter("textures", write_image),
    "Sprite": Exporter("sprites", write_image),
    "Mesh": Exporter("meshes", write_mesh),
    "AudioClip": Exporter("audio", write_audio),
    "TextAsset": Exporter("text", write_text),
    "Font": Exporter("fonts", write_font),
}


def export_assets(env, out_dir: Path) -> dict:
    unique = defaultdict(UniqueNames)
    index: dict[str, list[dict]] = defaultdict(list)
    errors: list[dict] = []
    for obj in env.objects:
        exporter = EXPORTERS.get(obj.type.name)
        if exporter is None:
            continue
        folder = out_dir / exporter.folder
        folder.mkdir(parents=True, exist_ok=True)
        try:
            asset = obj.parse_as_object()
            name = safe_filename(getattr(asset, "m_Name", "") or "", f"{obj.type.name}_{obj.path_id}")
            stem = unique[exporter.folder].claim(name, obj.path_id, "")
            files = exporter.write(asset, folder / stem)
        except Exception as error:  # record and continue: one bad asset should not stop the export
            errors.append({"type": obj.type.name, "asset": f"{obj.assets_file.name}#{obj.path_id}", "error": repr(error)})
            continue
        for path in files:
            index[exporter.folder].append({"file": path.name, "name": name, "asset": f"{obj.assets_file.name}#{obj.path_id}"})
    for folder, entries in index.items():
        write_json(out_dir / folder / "_index.json", entries)
    write_json(out_dir / "_errors.json", errors)
    if errors:
        print(f"warning: {len(errors)} assets failed, see _errors.json", file=sys.stderr)
    return {"exported": {folder: len(entries) for folder, entries in sorted(index.items())}, "errors": len(errors)}
