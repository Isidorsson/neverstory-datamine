import unittest
from types import SimpleNamespace

from neverstory_mine.unity_env import ScriptInfo, retype_string_arrays


def node(level, type_, name):
    return SimpleNamespace(m_Level=level, m_Type=type_, m_Name=name, m_MetaFlag=0)


def string_field(name, level=1):
    return [node(level, "string", name), node(level + 1, "Array", "Array"),
            node(level + 2, "int", "size"), node(level + 2, "char", "data")]


class RetypeStringArraysTest(unittest.TestCase):
    def test_string_array_becomes_vector(self):
        nodes = [node(1, "string", "cellNames"), node(2, "Array", "Array"), node(3, "int", "size"),
                 *string_field("data", level=3), node(1, "int", "after")]
        fixed = retype_string_arrays(nodes)
        self.assertEqual(fixed[0].m_Type, "vector")
        self.assertEqual(fixed[3].m_Type, "string")  # the element type stays a string

    def test_plain_string_is_untouched(self):
        fixed = retype_string_arrays([*string_field("id"), node(1, "int", "after")])
        self.assertEqual([n.m_Type for n in fixed], ["string", "Array", "int", "char", "int"])

    def test_input_nodes_are_not_mutated(self):
        nodes = [node(1, "string", "names"), node(2, "Array", "Array"), node(3, "int", "size"),
                 node(3, "string", "data")]
        retype_string_arrays(nodes)
        self.assertEqual(nodes[0].m_Type, "string")


class ScriptInfoTest(unittest.TestCase):
    def test_game_code_with_or_without_dll_suffix(self):
        self.assertTrue(ScriptInfo("DesertRPG.Runtime.dll", "DesertRPG.Combat", "Health").is_game_code)
        self.assertTrue(ScriptInfo("DesertRPG.Runtime", "", "X").is_game_code)
        self.assertFalse(ScriptInfo("Unity.InputSystem.dll", "", "X").is_game_code)


if __name__ == "__main__":
    unittest.main()
