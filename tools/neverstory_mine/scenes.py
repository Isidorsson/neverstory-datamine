"""Scene contents: placed objects with game components (spawners, NPCs, portals, ...),
their world positions, the props used, and a readable hierarchy per scene."""

from collections import Counter, defaultdict
from dataclasses import dataclass, field
from pathlib import Path

from .game import GameInstall
from .output import write_json
from .references import NameIndex, resolve_references
from .transforms import Pose, compose, pose_from_transform, rounded
from .unity_env import read_script

TRANSFORM_TYPES = ("Transform", "RectTransform")


@dataclass
class SceneNode:
    name: str
    active: bool
    component_ids: list[int]
    transform_id: int | None = None
    children: list[int] = field(default_factory=list)  # GameObject path ids


def dump_scenes(env, install: GameInstall, names: NameIndex, out_dir: Path) -> dict:
    objects_by_file = group_objects_by_file(env)
    summary = {}
    for level_index, scene_file in enumerate(install.scene_files):
        scene = install.scene_name(level_index)
        objects = objects_by_file.get(scene_file.name.lower(), {})
        result = dump_scene(objects, names)
        result = {"scene": scene, "file": scene_file.name, "unity_path": install.scene_paths[level_index], **result}
        write_json(out_dir / f"{scene}.json", {k: v for k, v in result.items() if k != "tree"})
        (out_dir / f"{scene}.tree.txt").write_text("\n".join(result["tree"]), encoding="utf-8")
        summary[scene] = {"objects": result["object_count"], "with_game_components": len(result["placed"])}
    write_json(out_dir / "index.json", summary)
    return {"scenes": len(summary)}


def group_objects_by_file(env) -> dict[str, dict[int, object]]:
    grouped: dict[str, dict[int, object]] = defaultdict(dict)
    for obj in env.objects:
        grouped[obj.assets_file.name.lower()][obj.path_id] = obj
    return grouped


def dump_scene(objects: dict[int, object], names: NameIndex) -> dict:
    nodes, transforms = read_hierarchy(objects)
    poses = world_poses(transforms)
    roots = [gid for gid, node in nodes.items() if transforms.get(node.transform_id, {}).get("father") in (None, 0)]
    paths = hierarchy_paths(nodes, roots)
    placed, props = [], Counter()
    for gid, node in nodes.items():
        components = read_components(node, objects, names, props)
        if components:
            pose = poses.get(node.transform_id, Pose())
            placed.append({
                "path": paths[gid],
                "active": node.active,
                "position": rounded(pose.position),
                "rotation": rounded(pose.rotation, 4),
                "components": components,
            })
    placed.sort(key=lambda item: item["path"])
    return {
        "object_count": len(nodes),
        "placed": placed,
        "props": dict(props.most_common()),
        "tree": render_tree(nodes, roots, objects),
    }


def read_hierarchy(objects) -> tuple[dict[int, SceneNode], dict[int, dict]]:
    nodes: dict[int, SceneNode] = {}
    transforms: dict[int, dict] = {}
    for pid, obj in objects.items():
        if obj.type.name == "GameObject":
            data = obj.parse_as_dict()
            ids = [c["component"]["m_PathID"] for c in data["m_Component"]]
            nodes[pid] = SceneNode(data["m_Name"], bool(data["m_IsActive"]), ids)
        elif obj.type.name in TRANSFORM_TYPES:
            data = obj.parse_as_dict()
            transforms[pid] = {
                "pose": pose_from_transform(data),
                "father": data["m_Father"]["m_PathID"],
                "gameobject": data["m_GameObject"]["m_PathID"],
            }
    transform_owner = {tid: t["gameobject"] for tid, t in transforms.items()}
    for tid, t in transforms.items():
        if t["gameobject"] in nodes:
            nodes[t["gameobject"]].transform_id = tid
        parent = transform_owner.get(t["father"])
        if parent in nodes:
            nodes[parent].children.append(t["gameobject"])
    return nodes, transforms


def world_poses(transforms: dict[int, dict]) -> dict[int, Pose]:
    cache: dict[int, Pose] = {}

    def resolve(tid: int) -> Pose:
        if tid not in cache:
            t = transforms[tid]
            parent = t["father"]
            cache[tid] = compose(resolve(parent), t["pose"]) if parent in transforms else t["pose"]
        return cache[tid]

    for tid in transforms:
        resolve(tid)
    return cache


def hierarchy_paths(nodes: dict[int, SceneNode], roots: list[int]) -> dict[int, str]:
    paths: dict[int, str] = {}
    stack = [(gid, nodes[gid].name) for gid in roots]
    while stack:
        gid, path = stack.pop()
        paths[gid] = path
        stack.extend((child, f"{path}/{nodes[child].name}") for child in nodes[gid].children if child in nodes)
    return paths


def read_components(node: SceneNode, objects, names: NameIndex, props: Counter) -> dict:
    components = {}
    for cid in node.component_ids:
        obj = objects.get(cid)
        if obj is None:
            continue
        if obj.type.name == "MeshFilter":
            mesh = resolve_references(obj.parse_as_dict()["m_Mesh"], obj.assets_file, names)
            props[str(mesh)] += 1
            continue
        if obj.type.name != "MonoBehaviour":
            continue
        script = read_script(obj)
        if script is None or not script.is_game_code:
            continue
        try:
            data = resolve_references(obj.parse_as_dict(), obj.assets_file, names)
        except Exception as error:  # keep the placement even if the component layout is off
            data = {"_error": repr(error)}
        data.pop("m_Name", None)
        components[script.class_name] = data
    return components


def render_tree(nodes: dict[int, SceneNode], roots: list[int], objects) -> list[str]:
    lines = []
    stack = [(gid, 0) for gid in sorted(roots, key=lambda g: nodes[g].name, reverse=True)]
    while stack:
        gid, depth = stack.pop()
        node = nodes[gid]
        kinds = [component_label(objects.get(cid)) for cid in node.component_ids]
        kinds = [k for k in kinds if k and k not in TRANSFORM_TYPES]
        inactive = "" if node.active else " (inactive)"
        lines.append(f"{'  ' * depth}{node.name}{inactive}" + (f"  [{', '.join(kinds)}]" if kinds else ""))
        children = sorted((c for c in node.children if c in nodes), key=lambda c: nodes[c].name, reverse=True)
        stack.extend((child, depth + 1) for child in children)
    return lines


def component_label(obj) -> str | None:
    if obj is None:
        return None
    if obj.type.name == "MonoBehaviour":
        script = read_script(obj)
        return script.class_name if script else "MonoBehaviour"
    return obj.type.name
