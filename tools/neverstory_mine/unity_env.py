"""Loading Unity files with working MonoBehaviour type trees."""

from dataclasses import dataclass
from pathlib import Path
from types import SimpleNamespace

import UnityPy
from UnityPy.helpers.TypeTreeGenerator import TypeTreeGenerator

from .game import GameInstall

GAME_ASSEMBLY = "DesertRPG.Runtime"


@dataclass(frozen=True)
class ScriptInfo:
    assembly: str
    namespace: str
    class_name: str

    @property
    def is_game_code(self) -> bool:
        return self.assembly.removesuffix(".dll") == GAME_ASSEMBLY


def load_environment(install: GameInstall, files: list[Path]) -> UnityPy.Environment:
    env = UnityPy.load(*(str(f) for f in files))
    generator = FixedTypeTreeGenerator(install.unity_version)
    generator.load_local_dll_folder(str(install.managed_dir))
    env.typetree_generator = generator
    return env


class FixedTypeTreeGenerator(TypeTreeGenerator):
    """TypeTreeGeneratorAPI 0.0.10 types `string[]` / `List<string>` fields as `string`
    (whose Array holds strings instead of chars), so UnityPy reads them as one string and
    every later field shifts. Retype those nodes as `vector`."""

    def get_nodes(self, assembly: str, fullname: str):
        return retype_string_arrays(super().get_nodes(assembly, fullname))


def retype_string_arrays(nodes) -> list[SimpleNamespace]:
    """Copy a flat node list, turning `string` nodes whose Array holds non-char data into `vector`."""
    fixed = [
        SimpleNamespace(m_Level=n.m_Level, m_Type=n.m_Type, m_Name=n.m_Name, m_MetaFlag=n.m_MetaFlag)
        for n in nodes
    ]
    for i, node in enumerate(fixed[:-3]):
        array, data = fixed[i + 1], fixed[i + 3]
        is_string_array = node.m_Type == "string" and array.m_Type == "Array" and data.m_Type != "char"
        if is_string_array and data.m_Level == node.m_Level + 2:
            node.m_Type = "vector"
    return fixed


def read_script(obj) -> ScriptInfo | None:
    """The C# class behind a MonoBehaviour, or None if its script can't be resolved."""
    try:
        script = obj.parse_monobehaviour_head().m_Script.deref_parse_as_object()
    except Exception:  # missing or stripped MonoScript: treat as unknown
        return None
    return ScriptInfo(script.m_AssemblyName, script.m_Namespace, script.m_ClassName)
