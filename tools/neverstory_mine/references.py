"""Turning Unity object references (file id + path id) into readable names."""

import os

# MonoBehaviour header fields: the class is already the output file name.
OMITTED_FIELDS = {"m_GameObject", "m_Enabled", "m_Script", "m_EditorHideFlags", "m_EditorClassIdentifier"}

NameIndex = dict[tuple[str, int], str]


def build_name_index(env) -> NameIndex:
    """Map (asset file name, path id) to "Type:Name". Components take their GameObject's name."""
    gameobject_names = {
        (obj.assets_file.name.lower(), obj.path_id): obj.peek_name()
        for obj in env.objects
        if obj.type.name == "GameObject"
    }
    index: NameIndex = {}
    for obj in env.objects:
        key = (obj.assets_file.name.lower(), obj.path_id)
        name = gameobject_names.get(key) or own_name(obj) or owner_name(obj, gameobject_names)
        index[key] = f"{obj.type.name}:{name}" if name else obj.type.name
    return index


def own_name(obj) -> str | None:
    try:
        if obj.type.name == "MonoBehaviour":
            return obj.parse_monobehaviour_head().m_Name or None
        return obj.peek_name() or None
    except Exception:  # types without an m_Name field
        return None


def owner_name(obj, gameobject_names) -> str | None:
    if obj.type.name not in ("Transform", "RectTransform", "MonoBehaviour"):
        return None
    try:
        if obj.type.name == "MonoBehaviour":
            owner = obj.parse_monobehaviour_head().m_GameObject
        else:
            owner = obj.parse_as_object().m_GameObject
    except Exception:  # unreadable component: keep the bare type name
        return None
    return gameobject_names.get((obj.assets_file.name.lower(), owner.path_id))


def resolve_references(value, assets_file, names: NameIndex):
    if isinstance(value, dict):
        if value.keys() == {"m_FileID", "m_PathID"}:
            return describe_reference(value, assets_file, names)
        return {
            key: resolve_references(item, assets_file, names)
            for key, item in value.items()
            if key not in OMITTED_FIELDS
        }
    if isinstance(value, list):
        return [resolve_references(item, assets_file, names) for item in value]
    if isinstance(value, bytes):
        return value.hex()
    return value


def describe_reference(pptr: dict, assets_file, names: NameIndex):
    file_id, path_id = pptr["m_FileID"], pptr["m_PathID"]
    if path_id == 0:
        return None
    if file_id == 0:
        file_name = assets_file.name
    elif file_id <= len(assets_file.externals):
        file_name = os.path.basename(assets_file.externals[file_id - 1].path)
    else:
        return f"{assets_file.name}:file{file_id}#{path_id}"
    return names.get((file_name.lower(), path_id), f"{file_name}#{path_id}")
